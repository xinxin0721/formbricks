import { Response, Survey } from "@formbricks/database/prisma";
import { logger } from "@formbricks/logger";
import { Result, okVoid } from "@formbricks/types/error-handlers";
import { TSurveyElementTypeEnum } from "@formbricks/types/surveys/elements";
import { TSurveyQuestionTypeEnum } from "@formbricks/types/surveys/types";
import { ApiErrorResponseV2 } from "@/modules/api/v2/types/api-error";
import { deleteFile } from "@/modules/storage/service";
import { parseStorageFileUrl } from "@/modules/storage/utils";

export const findAndDeleteUploadedFilesInResponse = async (
  responseData: Response["data"],
  questions: Survey["questions"],
  workspaceId?: string,
  blocks?: Survey["blocks"]
): Promise<Result<void, ApiErrorResponseV2>> => {
  const fileUploadElementIds = new Set<string>();

  // Extract from blocks (new block-based structure)
  if (Array.isArray(blocks)) {
    for (const block of blocks) {
      const blockObj = block as { elements?: Array<{ type: string; id: string }> };
      if (Array.isArray(blockObj.elements)) {
        for (const element of blockObj.elements) {
          if (element.type === TSurveyElementTypeEnum.FileUpload) {
            fileUploadElementIds.add(element.id);
          }
        }
      }
    }
  }

  // Extract from questions (legacy structure)
  for (const question of questions as Array<{ type: string; id: string }>) {
    if (question.type === TSurveyQuestionTypeEnum.FileUpload) {
      fileUploadElementIds.add(question.id);
    }
  }

  const fileUrls = Object.entries(responseData)
    .filter(([elementId]) => fileUploadElementIds.has(elementId))
    .flatMap(([, elementResponse]) => elementResponse as string[]);

  const deletionPromises = fileUrls.map(async (fileUrl) => {
    try {
      const storageFile = parseStorageFileUrl(fileUrl);

      if (!storageFile) {
        throw new Error(`Invalid storage file URL: ${fileUrl}`);
      }
      return deleteFile(storageFile.storageId, storageFile.accessType, storageFile.fileName, workspaceId);
    } catch (error) {
      logger.error({ error, fileUrl }, "Failed to delete file");
    }
  });

  await Promise.all(deletionPromises);

  return okVoid();
};
