import { fileUploadQuestion, openTextQuestion, responseData, surveyId, workspaceId } from "./__mocks__/utils.mock";
import { beforeEach, describe, expect, test, vi } from "vitest";
import { logger } from "@formbricks/logger";
import { okVoid } from "@formbricks/types/error-handlers";
import { deleteFile } from "@/modules/storage/service";
import { findAndDeleteUploadedFilesInResponse } from "../utils";

vi.mock("@formbricks/logger", () => ({
  logger: {
    error: vi.fn(),
    warn: vi.fn(),
  },
}));

vi.mock("@/modules/storage/service", () => ({
  deleteFile: vi.fn(),
}));

const blocks: any[] = [];

describe("findAndDeleteUploadedFilesInResponse", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  test("delete files for file upload questions and return okVoid", async () => {
    vi.mocked(deleteFile).mockResolvedValue({ ok: true, data: undefined });

    const result = await findAndDeleteUploadedFilesInResponse(responseData, [fileUploadQuestion], blocks, workspaceId, surveyId);

    expect(deleteFile).toHaveBeenCalledTimes(2);
    expect(deleteFile).toHaveBeenCalledWith(workspaceId, "private", `surveys/${surveyId}/elements/${fileUploadQuestion.id}/file1--fid--abc.png`, workspaceId);
    expect(deleteFile).toHaveBeenCalledWith(workspaceId, "private", `surveys/${surveyId}/elements/${fileUploadQuestion.id}/file2--fid--def.pdf`, workspaceId);
    expect(result).toEqual(okVoid());
  });

  test("not call deleteFile if no file upload questions match response data", async () => {
    const result = await findAndDeleteUploadedFilesInResponse(responseData, [openTextQuestion], blocks, workspaceId, surveyId);

    expect(deleteFile).not.toHaveBeenCalled();
    expect(result).toEqual(okVoid());
  });

  test("handle out-of-scope and invalid file URLs and log warnings", async () => {
    const invalidFileUrl = "https://example.com/invalid-url";
    const responseData = {
      [fileUploadQuestion.id]: [invalidFileUrl],
    };

    const loggerWarnSpy = vi.spyOn(logger, "warn");

    const result = await findAndDeleteUploadedFilesInResponse(responseData, [fileUploadQuestion], blocks, workspaceId, surveyId);

    expect(deleteFile).not.toHaveBeenCalled();
    expect(loggerWarnSpy).toHaveBeenCalled();
    expect(result).toEqual(okVoid());

    loggerWarnSpy.mockRestore();
  });

  test("process multiple file URLs", async () => {
    vi.mocked(deleteFile).mockResolvedValue({ ok: true, data: undefined });

    const result = await findAndDeleteUploadedFilesInResponse(responseData, [fileUploadQuestion], blocks, workspaceId, surveyId);

    expect(deleteFile).toHaveBeenCalledTimes(2);
    expect(deleteFile).toHaveBeenNthCalledWith(1, workspaceId, "private", `surveys/${surveyId}/elements/${fileUploadQuestion.id}/file1--fid--abc.png`, workspaceId);
    expect(deleteFile).toHaveBeenNthCalledWith(2, workspaceId, "private", `surveys/${surveyId}/elements/${fileUploadQuestion.id}/file2--fid--def.pdf`, workspaceId);
    expect(result).toEqual(okVoid());
  });

  test("skip out-of-scope URLs and log warning", async () => {
    const outOfScopeUrl = "/storage/other-workspace/private/surveys/other-survey/elements/other-element/file--fid--abc.png";
    const responseData = {
      [fileUploadQuestion.id]: [outOfScopeUrl],
    };

    const loggerWarnSpy = vi.spyOn(logger, "warn");

    const result = await findAndDeleteUploadedFilesInResponse(responseData, [fileUploadQuestion], blocks, workspaceId, surveyId);

    expect(deleteFile).not.toHaveBeenCalled();
    expect(loggerWarnSpy).toHaveBeenCalled();
    expect(result).toEqual(okVoid());

    loggerWarnSpy.mockRestore();
  });
});
