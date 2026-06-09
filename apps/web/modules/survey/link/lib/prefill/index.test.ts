import "@testing-library/jest-dom/vitest";
import { describe, expect, test } from "vitest";
import { TSurveyElementTypeEnum } from "@formbricks/types/surveys/elements";
import { TSurvey } from "@formbricks/types/surveys/types";
import { FORBIDDEN_IDS } from "@formbricks/types/surveys/validation";
import { getPrefillValue } from "./index";

describe("prefill integration tests", () => {
  const mockSurvey = {
    id: "survey1",
    name: "Test Survey",
    createdAt: new Date(),
    updatedAt: new Date(),
    blocks: [
      {
        id: "block1",
        elements: [
          {
            id: "q1",
            type: TSurveyElementTypeEnum.OpenText,
            headline: { default: "Open Text Question" },
            required: true,
            inputType: "text",
            charLimit: { enabled: false },
          },
          {
            id: "q2",
            type: TSurveyElementTypeEnum.MultipleChoiceSingle,
            headline: { default: "Multiple Choice Question" },
            required: false,
            choices: [
              { id: "c1", label: { default: "Option 1" } },
              { id: "c2", label: { default: "Option 2" } },
            ],
            shuffleOption: "none",
          },
          {
            id: "q3",
            type: TSurveyElementTypeEnum.MultipleChoiceSingle,
            headline: { default: "Multiple Choice with Other" },
            required: false,
            choices: [
              { id: "c3", label: { default: "Option 3" } },
              { id: "other", label: { default: "Other" } },
            ],
            shuffleOption: "none",
          },
          {
            id: "q4",
            type: TSurveyElementTypeEnum.MultipleChoiceMulti,
            headline: { default: "Multiple Choice Multi" },
            required: false,
            choices: [
              { id: "c4", label: { default: "Option 4" } },
              { id: "c5", label: { default: "Option 5" } },
            ],
            shuffleOption: "none",
          },
          {
            id: "q5",
            type: TSurveyElementTypeEnum.MultipleChoiceMulti,
            headline: { default: "Multiple Choice Multi with Other" },
            required: false,
            choices: [
              { id: "c6", label: { default: "Option 6" } },
              { id: "other", label: { default: "Other" } },
            ],
            shuffleOption: "none",
          },
          {
            id: "q6",
            type: TSurveyElementTypeEnum.NPS,
            headline: { default: "NPS Question" },
            required: false,
            lowerLabel: { default: "Not likely" },
            upperLabel: { default: "Very likely" },
          },

          {
            id: "q8",
            type: TSurveyElementTypeEnum.Consent,
            headline: { default: "Consent Question" },
            required: true,
            label: { default: "I agree" },
          },
          {
            id: "q9",
            type: TSurveyElementTypeEnum.Rating,
            headline: { default: "Rating Question" },
            required: false,
            range: 5,
            scale: "number",
            lowerLabel: { default: "Not good" },
            upperLabel: { default: "Very good" },
          },
          {
            id: "q10",
            type: TSurveyElementTypeEnum.PictureSelection,
            headline: { default: "Picture Selection" },
            required: false,
            choices: [
              { id: "p1", imageUrl: "image1.jpg" },
              { id: "p2", imageUrl: "image2.jpg" },
            ],
            allowMulti: false,
          },
          {
            id: "q11",
            type: TSurveyElementTypeEnum.PictureSelection,
            headline: { default: "Multi Picture Selection" },
            required: false,
            choices: [
              { id: "p3", imageUrl: "image3.jpg" },
              { id: "p4", imageUrl: "image4.jpg" },
            ],
            allowMulti: true,
          },
        ],
      },
    ],
    welcomeCard: {
      enabled: true,
      headline: { default: "Welcome" },
      subheader: { default: "" },
      buttonLabel: { default: "Start" },
    },
    hiddenFields: {},
    languages: {
      default: "default",
    },
    status: "draft",
  } as unknown as TSurvey;

  test("returns undefined when no valid questions are matched", () => {
    const searchParams = new URLSearchParams();
    const result = getPrefillValue(mockSurvey, searchParams, "default");
    expect(result).toBeUndefined();
  });

  test("ignores forbidden IDs", () => {
    const searchParams = new URLSearchParams();
    FORBIDDEN_IDS.forEach((id) => {
      searchParams.set(id, "value");
    });
    const result = getPrefillValue(mockSurvey, searchParams, "default");
    expect(result).toBeUndefined();
  });

  test("correctly handles OpenText questions", () => {
    const searchParams = new URLSearchParams();
    searchParams.set("q1", "Open text answer");
    const result = getPrefillValue(mockSurvey, searchParams, "default");
    expect(result?.responseData).toEqual({ q1: "Open text answer" });
  });

  test("validates MultipleChoiceSingle questions with label", () => {
    const searchParams = new URLSearchParams();
    searchParams.set("q2", "Option 1");
    const result = getPrefillValue(mockSurvey, searchParams, "default");
    expect(result?.responseData).toEqual({ q2: "Option 1" });
  });

  test("validates MultipleChoiceSingle questions with option ID", () => {
    const searchParams = new URLSearchParams();
    searchParams.set("q2", "c2");
    const result = getPrefillValue(mockSurvey, searchParams, "default");
    // Option ID is converted to label
    expect(result?.responseData).toEqual({ q2: "Option 2" });
  });

  test("invalidates MultipleChoiceSingle with non-existent option", () => {
    const searchParams = new URLSearchParams();
    searchParams.set("q2", "Non-existent option");
    const result = getPrefillValue(mockSurvey, searchParams, "default");
    expect(result).toBeUndefined();
  });

  test("handles MultipleChoiceSingle with Other option", () => {
    const searchParams = new URLSearchParams();
    searchParams.set("q3", "Custom answer");
    const result = getPrefillValue(mockSurvey, searchParams, "default");
    expect(result?.responseData).toEqual({ q3: "Custom answer" });
    expect(result?.needsConfirmationIds.has("q3")).toBe(true);
  });

  test("handles MultipleChoiceMulti questions with labels", () => {
    const searchParams = new URLSearchParams();
    searchParams.set("q4", "Option 4,Option 5");
    const result = getPrefillValue(mockSurvey, searchParams, "default");
    expect(result?.responseData).toEqual({ q4: ["Option 4", "Option 5"] });
  });

  test("handles MultipleChoiceMulti questions with option IDs", () => {
    const searchParams = new URLSearchParams();
    searchParams.set("q4", "c4,c5");
    const result = getPrefillValue(mockSurvey, searchParams, "default");
    // Option IDs are converted to labels
    expect(result?.responseData).toEqual({ q4: ["Option 4", "Option 5"] });
  });

  test("handles MultipleChoiceMulti with mixed IDs and labels", () => {
    const searchParams = new URLSearchParams();
    searchParams.set("q4", "c4,Option 5");
    const result = getPrefillValue(mockSurvey, searchParams, "default");
    // Mixed: ID converted to label + label stays as-is
    expect(result?.responseData).toEqual({ q4: ["Option 4", "Option 5"] });
  });

  test("handles MultipleChoiceMulti with Other", () => {
    const searchParams = new URLSearchParams();
    searchParams.set("q5", "Option 6,Custom answer");
    const result = getPrefillValue(mockSurvey, searchParams, "default");
    expect(result?.responseData).toEqual({ q5: ["Option 6", "Custom answer"] });
    expect(result?.needsConfirmationIds.has("q5")).toBe(true);
  });

  test("validates NPS questions", () => {
    const searchParams = new URLSearchParams();
    searchParams.set("q6", "7");
    const result = getPrefillValue(mockSurvey, searchParams, "default");
    expect(result?.responseData).toEqual({ q6: 7 });
  });

  test("invalidates NPS with out-of-range values", () => {
    const searchParams = new URLSearchParams();
    searchParams.set("q6", "11");
    const result = getPrefillValue(mockSurvey, searchParams, "default");
    expect(result).toBeUndefined();
  });

  test("validates Consent questions", () => {
    const searchParams = new URLSearchParams();
    searchParams.set("q8", "accepted");
    const result = getPrefillValue(mockSurvey, searchParams, "default");
    expect(result?.responseData).toEqual({ q8: "accepted" });
  });

  test("invalidates required Consent questions with dismissed value", () => {
    const searchParams = new URLSearchParams();
    searchParams.set("q8", "dismissed");
    const result = getPrefillValue(mockSurvey, searchParams, "default");
    expect(result).toBeUndefined();
  });

  test("validates Rating questions within range", () => {
    const searchParams = new URLSearchParams();
    searchParams.set("q9", "3");
    const result = getPrefillValue(mockSurvey, searchParams, "default");
    expect(result?.responseData).toEqual({ q9: 3 });
  });

  test("invalidates Rating questions out of range", () => {
    const searchParams = new URLSearchParams();
    searchParams.set("q9", "6");
    const result = getPrefillValue(mockSurvey, searchParams, "default");
    expect(result).toBeUndefined();
  });

  test("handles single PictureSelection with index", () => {
    const searchParams = new URLSearchParams();
    searchParams.set("q10", "1");
    const result = getPrefillValue(mockSurvey, searchParams, "default");
    expect(result?.responseData).toEqual({ q10: ["p1"] });
  });

  test("handles multi PictureSelection with indices", () => {
    const searchParams = new URLSearchParams();
    searchParams.set("q11", "1,2");
    const result = getPrefillValue(mockSurvey, searchParams, "default");
    expect(result?.responseData).toEqual({ q11: ["p3", "p4"] });
  });

  test("handles multiple valid questions", () => {
    const searchParams = new URLSearchParams();
    searchParams.set("q1", "Open text answer");
    searchParams.set("q2", "Option 2");
    searchParams.set("q6", "9");
    const result = getPrefillValue(mockSurvey, searchParams, "default");
    expect(result?.responseData).toEqual({
      q1: "Open text answer",
      q2: "Option 2",
      q6: 9,
    });
  });

  test("handles questions with invalid JSON in NPS/Rating", () => {
    const searchParams = new URLSearchParams();
    searchParams.set("q6", "{invalid&json}");
    const result = getPrefillValue(mockSurvey, searchParams, "default");
    expect(result).toBeUndefined();
  });

  test("handles empty required fields", () => {
    const searchParams = new URLSearchParams();
    searchParams.set("q1", "");
    const result = getPrefillValue(mockSurvey, searchParams, "default");
    expect(result).toBeUndefined();
  });

  test("handles whitespace in comma-separated values", () => {
    const searchParams = new URLSearchParams();
    searchParams.set("q4", "Option 4 ,  Option 5");
    const result = getPrefillValue(mockSurvey, searchParams, "default");
    expect(result?.responseData).toEqual({ q4: ["Option 4", "Option 5"] });
  });

  test("ignores trailing commas in multi-select", () => {
    const searchParams = new URLSearchParams();
    searchParams.set("q4", "Option 4,Option 5,");
    const result = getPrefillValue(mockSurvey, searchParams, "default");
    expect(result?.responseData).toEqual({ q4: ["Option 4", "Option 5"] });
  });

  // --- New tests for enhanced prefill behavior ---

  describe("default language fallback", () => {
    const i18nSurvey = {
      ...mockSurvey,
      blocks: [
        {
          id: "block1",
          elements: [
            {
              id: "qi1",
              type: TSurveyElementTypeEnum.MultipleChoiceSingle,
              headline: { default: "Frage" },
              required: false,
              choices: [
                { id: "ci1", label: { default: "Option A", de: "Option A DE" } },
                { id: "ci2", label: { default: "Option B", de: "Option B DE" } },
              ],
              shuffleOption: "none",
            },
          ],
        },
      ],
    } as unknown as TSurvey;

    test("matches by default language label when current language label doesn't match", () => {
      const searchParams = new URLSearchParams();
      searchParams.set("qi1", "Option A"); // default label, not German
      const result = getPrefillValue(i18nSurvey, searchParams, "de");
      expect(result?.responseData).toEqual({ qi1: "Option A DE" }); // transformer returns current language label
    });

    test("prefers current language label over default", () => {
      const searchParams = new URLSearchParams();
      searchParams.set("qi1", "Option B DE"); // German label
      const result = getPrefillValue(i18nSurvey, searchParams, "de");
      expect(result?.responseData).toEqual({ qi1: "Option B DE" });
    });
  });

  describe("picture selection by choice ID", () => {
    test("prefills single picture selection by choice ID", () => {
      const searchParams = new URLSearchParams();
      searchParams.set("q10", "p1");
      const result = getPrefillValue(mockSurvey, searchParams, "default");
      expect(result?.responseData).toEqual({ q10: ["p1"] });
    });

    test("prefills multi picture selection by choice IDs", () => {
      const searchParams = new URLSearchParams();
      searchParams.set("q11", "p3,p4");
      const result = getPrefillValue(mockSurvey, searchParams, "default");
      expect(result?.responseData).toEqual({ q11: ["p3", "p4"] });
    });

    test("prefills picture selection with mixed IDs and indices", () => {
      const searchParams = new URLSearchParams();
      searchParams.set("q11", "p3,2");
      const result = getPrefillValue(mockSurvey, searchParams, "default");
      expect(result?.responseData).toEqual({ q11: ["p3", "p4"] });
    });

    test("deduplicates picture selection when same choice is referenced twice", () => {
      const searchParams = new URLSearchParams();
      searchParams.set("q11", "p3,1"); // both refer to p3 (index 1 = p3)
      const result = getPrefillValue(mockSurvey, searchParams, "default");
      expect(result?.responseData).toEqual({ q11: ["p3"] });
    });
  });

  describe("skip invalid individual values", () => {
    test("multi-select keeps valid values and skips invalid ones (no other option)", () => {
      const searchParams = new URLSearchParams();
      searchParams.set("q4", "Option 4,NonExistent,Option 5");
      const result = getPrefillValue(mockSurvey, searchParams, "default");
      expect(result?.responseData).toEqual({ q4: ["Option 4", "Option 5"] });
    });

    test("multi-select returns undefined when all values are invalid (no other option)", () => {
      const searchParams = new URLSearchParams();
      searchParams.set("q4", "Bad1,Bad2");
      const result = getPrefillValue(mockSurvey, searchParams, "default");
      expect(result).toBeUndefined();
    });

    test("multi-select with other keeps only first free-text other value", () => {
      const searchParams = new URLSearchParams();
      searchParams.set("q5", "Option 6,Custom1,Custom2");
      const result = getPrefillValue(mockSurvey, searchParams, "default");
      expect(result?.responseData).toEqual({ q5: ["Option 6", "Custom1"] });
    });

    test("picture selection keeps valid indices and skips invalid ones", () => {
      const searchParams = new URLSearchParams();
      searchParams.set("q11", "1,99,2");
      const result = getPrefillValue(mockSurvey, searchParams, "default");
      expect(result?.responseData).toEqual({ q11: ["p3", "p4"] });
    });

    test("picture selection returns undefined when all indices are invalid", () => {
      const searchParams = new URLSearchParams();
      searchParams.set("q11", "99,100");
      const result = getPrefillValue(mockSurvey, searchParams, "default");
      expect(result).toBeUndefined();
    });
  });

  describe("other option special handling", () => {
    test("single select: matching 'Other' label treats it as other path", () => {
      const searchParams = new URLSearchParams();
      searchParams.set("q3", "Other");
      const result = getPrefillValue(mockSurvey, searchParams, "default");
      // "Other" is the label of the "other" choice → treated as other path
      expect(result?.responseData).toEqual({ q3: "Other" });
      expect(result?.needsConfirmationIds.has("q3")).toBe(true);
    });

    test("multi select: matching 'Other' label skips it (not added as matched label)", () => {
      const searchParams = new URLSearchParams();
      searchParams.set("q5", "Option 6,Other");
      const result = getPrefillValue(mockSurvey, searchParams, "default");
      // "Other" label is skipped, only Option 6 is matched
      expect(result?.responseData).toEqual({ q5: ["Option 6"] });
      // No confirmation needed since no free-text other value
      expect(result?.needsConfirmationIds.has("q5")).toBe(false);
    });

    test("needsConfirmationIds is empty when no other text is involved", () => {
      const searchParams = new URLSearchParams();
      searchParams.set("q2", "Option 1");
      const result = getPrefillValue(mockSurvey, searchParams, "default");
      expect(result?.needsConfirmationIds.size).toBe(0);
    });
  });

  describe("error isolation", () => {
    test("single bad prefill does not affect other valid prefills", () => {
      const searchParams = new URLSearchParams();
      searchParams.set("q1", "Valid text");
      searchParams.set("q6", "99"); // invalid NPS
      searchParams.set("q2", "Option 1");
      const result = getPrefillValue(mockSurvey, searchParams, "default");
      expect(result?.responseData).toEqual({
        q1: "Valid text",
        q2: "Option 1",
      });
    });
  });
});
