import { Response, Survey } from "@formbricks/database/prisma";
import { logger } from "@formbricks/logger";
import { Result, okVoid } from "@formbricks/types/error-handlers";
import { TSurveyQuestionTypeEnum } from "@formbricks/types/surveys/types";
import { ApiErrorResponseV2 } from "@/modules/api/v2/types/api-error";
import { deleteFile } from "@/modules/storage/service";
import { isScopedPrivateUploadUrl, parseStorageFileUrl } from "@/modules/storage/utils";

export const findAndDeleteUploadedFilesInResponse = async (
  responseData: Response["data"],
  questions: Survey["questions"],
  blocks: Survey["blocks"],
  workspaceId: string,
  surveyId: string
): Promise<Result<void, ApiErrorResponseV2>> => {
  const fileUploadQuestions = new Set(
    questions
      .filter(
        (question: { type: string; id: string }) => question.type === TSurveyQuestionTypeEnum.FileUpload
      )
      .map((q: { type: string; id: string }) => q.id)
  );

  // Also collect from blocks for modern surveys
  if (blocks) {
    for (const block of blocks) {
      for (const element of block.elements) {
        if (element.type === "fileUpload") {
          fileUploadQuestions.add(element.id);
        }
      }
    }
  }

  const fileUrlsWithElementId = Object.entries(responseData)
    .filter(([questionId]) => fileUploadQuestions.has(questionId))
    .flatMap(([questionId, questionResponse]) =>
      (questionResponse as string[]).map((url) => ({ url, elementId: questionId }))
    );

  const deletionPromises = fileUrlsWithElementId.map(async ({ url: fileUrl, elementId }) => {
    try {
      if (
        !isScopedPrivateUploadUrl({
          fileUrl,
          workspaceId,
          surveyId,
          elementId,
        })
      ) {
        logger.warn(
          { fileUrl, surveyId, workspaceId },
          "Skipping deletion of out-of-scope file URL"
        );
        return;
      }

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
