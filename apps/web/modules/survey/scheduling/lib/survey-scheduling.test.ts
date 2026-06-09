import { describe, expect, test, vi } from "vitest";

vi.mock("./date-utils", async (importOriginal) => {
  const actual = await importOriginal<typeof import("./date-utils")>();
  return {
    ...actual,
    // Identity function so tests focus on the cleanup rules, not date normalisation.
    normalizeDateOnlySelectionToSurveySchedulingDateTime: (date: Date | null) => date,
  };
});

vi.mock("@formbricks/database", () => ({ prisma: {} }));
vi.mock("@formbricks/logger", () => ({
  logger: { error: vi.fn(), info: vi.fn(), warn: vi.fn(), debug: vi.fn() },
}));
vi.mock("@/modules/ee/audit-logs/lib/handler", () => ({
  queueAuditEventWithoutRequest: vi.fn(),
}));

import { isSurveySchedulingDue, normalizeSurveyScheduling } from "./survey-scheduling";

const past = new Date("2026-04-10T22:00:00.000Z");
const futurePublish = new Date("2026-05-01T22:00:00.000Z");
const futureClose = new Date("2026-06-01T22:00:00.000Z");
const now = new Date("2026-04-17T12:30:00.000Z");

describe("normalizeSurveyScheduling", () => {
  test("clears publishOn when status is inProgress", () => {
    const result = normalizeSurveyScheduling({
      closeOn: futureClose,
      publishOn: futurePublish,
      status: "inProgress",
    });
    expect(result.publishOn).toBeNull();
    expect(result.closeOn).toEqual(futureClose);
  });

  test("clears closeOn when status is paused and publishOn is null", () => {
    const result = normalizeSurveyScheduling({
      closeOn: futureClose,
      publishOn: null,
      status: "paused",
    });
    expect(result.closeOn).toBeNull();
    expect(result.publishOn).toBeNull();
  });

  test("preserves both dates when status is paused and publishOn is set", () => {
    const result = normalizeSurveyScheduling({
      closeOn: futureClose,
      publishOn: futurePublish,
      status: "paused",
    });
    expect(result.publishOn).toEqual(futurePublish);
    expect(result.closeOn).toEqual(futureClose);
  });

  test("clears both dates when status is completed", () => {
    const result = normalizeSurveyScheduling({
      closeOn: futureClose,
      publishOn: futurePublish,
      status: "completed",
    });
    expect(result.publishOn).toBeNull();
    expect(result.closeOn).toBeNull();
  });

  test("preserves both dates when status is draft", () => {
    const result = normalizeSurveyScheduling({
      closeOn: futureClose,
      publishOn: futurePublish,
      status: "draft",
    });
    expect(result.publishOn).toEqual(futurePublish);
    expect(result.closeOn).toEqual(futureClose);
  });

  test("preserves closeOn without publishOn when status is draft", () => {
    const result = normalizeSurveyScheduling({
      closeOn: futureClose,
      publishOn: null,
      status: "draft",
    });
    expect(result.closeOn).toEqual(futureClose);
    expect(result.publishOn).toBeNull();
  });

  test("clears orphaned closeOn when paused survey loses publishOn (same-status edit)", () => {
    const result = normalizeSurveyScheduling({
      closeOn: futureClose,
      publishOn: null,
      status: "paused",
    });
    expect(result.closeOn).toBeNull();
  });

  test("throws when closeOn is not after publishOn", () => {
    expect(() =>
      normalizeSurveyScheduling({
        closeOn: futurePublish,
        publishOn: futureClose,
        status: "paused",
      })
    ).toThrow("Close date must be after publish date");
  });

  test("throws when closeOn equals publishOn", () => {
    expect(() =>
      normalizeSurveyScheduling({
        closeOn: futurePublish,
        publishOn: futurePublish,
        status: "paused",
      })
    ).toThrow("Close date must be after publish date");
  });

  test("passes through null dates without error", () => {
    const result = normalizeSurveyScheduling({
      closeOn: null,
      publishOn: null,
      status: "draft",
    });
    expect(result.publishOn).toBeNull();
    expect(result.closeOn).toBeNull();
  });

  test("is idempotent: re-normalising the output produces the same result", () => {
    const input = { closeOn: futureClose, publishOn: null as Date | null, status: "paused" as const };
    const first = normalizeSurveyScheduling(input);
    const second = normalizeSurveyScheduling({ ...first, status: "paused" });
    expect(second).toEqual(first);
  });
});

describe("isSurveySchedulingDue", () => {
  test("returns true when paused survey has due publishOn", () => {
    expect(isSurveySchedulingDue({ status: "paused", publishOn: past, closeOn: null }, now)).toBe(true);
  });

  test("returns true when inProgress survey has due closeOn", () => {
    expect(isSurveySchedulingDue({ status: "inProgress", publishOn: null, closeOn: past }, now)).toBe(true);
  });

  test("returns false when paused survey has future publishOn", () => {
    expect(isSurveySchedulingDue({ status: "paused", publishOn: futurePublish, closeOn: null }, now)).toBe(
      false
    );
  });

  test("returns false when inProgress survey has future closeOn", () => {
    expect(
      isSurveySchedulingDue({ status: "inProgress", publishOn: null, closeOn: futureClose }, now)
    ).toBe(false);
  });

  test("returns false when draft survey has due publishOn", () => {
    expect(isSurveySchedulingDue({ status: "draft", publishOn: past, closeOn: null }, now)).toBe(false);
  });

  test("returns false when completed survey has due closeOn", () => {
    expect(isSurveySchedulingDue({ status: "completed", publishOn: null, closeOn: past }, now)).toBe(false);
  });

  test("returns false when paused survey has due closeOn but no due publishOn", () => {
    expect(
      isSurveySchedulingDue({ status: "paused", publishOn: futurePublish, closeOn: past }, now)
    ).toBe(false);
  });

  test("returns false when inProgress survey has due publishOn but no due closeOn", () => {
    expect(
      isSurveySchedulingDue({ status: "inProgress", publishOn: past, closeOn: futureClose }, now)
    ).toBe(false);
  });

  test("returns false when all dates are null", () => {
    expect(isSurveySchedulingDue({ status: "paused", publishOn: null, closeOn: null }, now)).toBe(false);
  });
});
