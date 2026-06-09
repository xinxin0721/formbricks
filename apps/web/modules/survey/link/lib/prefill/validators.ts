import {
  TSurveyCesElement,
  TSurveyConsentElement,
  TSurveyCsatElement,
  TSurveyElement,
  TSurveyElementTypeEnum,
  TSurveyMultipleChoiceElement,
  TSurveyPictureSelectionElement,
  TSurveyRatingElement,
} from "@formbricks/types/surveys/elements";
import { matchOptionByIdOrLabel } from "./matchers";
import { parseCommaSeparated, parseNumber } from "./parsers";
import { TValidationResult } from "./types";

const invalid = (type?: TSurveyElementTypeEnum): TValidationResult => ({ isValid: false, type });

export const validateOpenText = (): TValidationResult => {
  return { isValid: true, type: TSurveyElementTypeEnum.OpenText };
};

export const validateMultipleChoiceSingle = (
  element: TSurveyMultipleChoiceElement,
  answer: string,
  language: string
): TValidationResult => {
  if (element.type !== TSurveyElementTypeEnum.MultipleChoiceSingle) {
    return invalid(TSurveyElementTypeEnum.MultipleChoiceSingle);
  }
  if (!element.choices || !Array.isArray(element.choices) || element.choices.length === 0) {
    return invalid(TSurveyElementTypeEnum.MultipleChoiceSingle);
  }

  const hasOther = element.choices.at(-1)?.id === "other";

  // Try matching by ID or label (new: supports both)
  const matchedChoice = matchOptionByIdOrLabel(element.choices, answer, language);
  if (matchedChoice) {
    // If matched choice IS the "other" option, treat as "other" path (needs user confirmation)
    if (matchedChoice.id === "other") {
      return {
        isValid: true,
        type: TSurveyElementTypeEnum.MultipleChoiceSingle,
        matchedChoice: null,
      };
    }
    return {
      isValid: true,
      type: TSurveyElementTypeEnum.MultipleChoiceSingle,
      matchedChoice,
    };
  }

  // If no match and has "other" option, accept any non-empty text as "other" value
  if (hasOther) {
    const trimmedAnswer = answer.trim();
    if (trimmedAnswer !== "") {
      return {
        isValid: true,
        type: TSurveyElementTypeEnum.MultipleChoiceSingle,
        matchedChoice: null, // null indicates "other" value
      };
    }
  }

  return invalid(TSurveyElementTypeEnum.MultipleChoiceSingle);
};

export const validateMultipleChoiceMulti = (
  element: TSurveyMultipleChoiceElement,
  answer: string,
  language: string
): TValidationResult => {
  if (element.type !== TSurveyElementTypeEnum.MultipleChoiceMulti) {
    return invalid(TSurveyElementTypeEnum.MultipleChoiceMulti);
  }

  if (!element.choices || !Array.isArray(element.choices) || element.choices.length === 0) {
    return invalid(TSurveyElementTypeEnum.MultipleChoiceMulti);
  }

  const hasOther = element.choices.at(-1)?.id === "other";
  const lastChoiceLabel = hasOther ? element.choices.at(-1)?.label?.[language] : undefined;

  const answerChoices = parseCommaSeparated(answer);

  if (answerChoices.length === 0) {
    return invalid(TSurveyElementTypeEnum.MultipleChoiceMulti);
  }

  // Process all answers and collect results
  const matched: string[] = [];
  const others: string[] = [];
  let freeTextOtherCount = 0;

  for (const ans of answerChoices) {
    const matchedChoice = matchOptionByIdOrLabel(element.choices, ans, language);

    if (matchedChoice) {
      // If matched choice IS the "other" option, treat the value as "other" text
      if (matchedChoice.id === "other") {
        // The value is the "Other" label itself — skip (no free text to add)
        continue;
      }
      const label = matchedChoice.label[language];
      if (label) {
        matched.push(label);
      }
      continue;
    }

    // Check if it's the "Other" label itself (matched via default language fallback)
    if (ans === lastChoiceLabel) {
      continue;
    }

    // It's a free-text "other" value
    if (hasOther) {
      freeTextOtherCount++;
      if (freeTextOtherCount > 1) {
        // Skip additional free-text "other" values (only one allowed)
        continue;
      }
      others.push(ans);
    } else {
      // No "other" option and doesn't match any choice — skip this value
      continue;
    }
  }

  // If no valid values found at all, invalidate
  if (matched.length === 0 && others.length === 0) {
    return invalid(TSurveyElementTypeEnum.MultipleChoiceMulti);
  }

  return {
    isValid: true,
    type: TSurveyElementTypeEnum.MultipleChoiceMulti,
    matched,
    others,
  };
};

export const validateNPS = (answer: string): TValidationResult => {
  const answerNumber = parseNumber(answer);
  if (answerNumber === null || answerNumber < 0 || answerNumber > 10) {
    return invalid(TSurveyElementTypeEnum.NPS);
  }
  return { isValid: true, type: TSurveyElementTypeEnum.NPS };
};

export const validateConsent = (element: TSurveyConsentElement, answer: string): TValidationResult => {
  if (element.type !== TSurveyElementTypeEnum.Consent) {
    return invalid(TSurveyElementTypeEnum.Consent);
  }
  if (element.required && answer === "dismissed") {
    return invalid(TSurveyElementTypeEnum.Consent);
  }
  if (answer !== "accepted" && answer !== "dismissed") {
    return invalid(TSurveyElementTypeEnum.Consent);
  }
  return { isValid: true, type: TSurveyElementTypeEnum.Consent };
};

export const validateRating = (
  element: TSurveyRatingElement | TSurveyCsatElement | TSurveyCesElement,
  answer: string
): TValidationResult => {
  const answerNumber = parseNumber(answer);
  if (answerNumber === null || answerNumber < 1 || answerNumber > (element.range ?? 5)) {
    return invalid(element.type);
  }
  return { isValid: true, type: element.type };
};

export const validatePictureSelection = (
  element: TSurveyPictureSelectionElement,
  answer: string
): TValidationResult => {
  if (element.type !== TSurveyElementTypeEnum.PictureSelection) {
    return invalid(TSurveyElementTypeEnum.PictureSelection);
  }
  if (!element.choices || !Array.isArray(element.choices) || element.choices.length === 0) {
    return invalid(TSurveyElementTypeEnum.PictureSelection);
  }

  const answerChoices = parseCommaSeparated(answer);
  const selectedIds: string[] = [];
  const seenIds = new Set<string>();

  // Validate all values and collect selected IDs
  for (const ans of answerChoices) {
    // Try matching as choice ID first
    const choiceById = element.choices.find((c) => c.id === ans);
    if (choiceById?.id) {
      if (!seenIds.has(choiceById.id)) {
        seenIds.add(choiceById.id);
        selectedIds.push(choiceById.id);
      }
      continue;
    }

    // Fall back to 1-based index (backward compatibility)
    const num = parseNumber(ans);
    if (num !== null && num >= 1 && num <= element.choices.length) {
      const choice = element.choices[num - 1];
      if (choice?.id && !seenIds.has(choice.id)) {
        seenIds.add(choice.id);
        selectedIds.push(choice.id);
      }
      continue;
    }

    // Invalid value — skip (don't invalidate entire field)
  }

  // If no valid selections found, invalidate
  if (selectedIds.length === 0) {
    return invalid(TSurveyElementTypeEnum.PictureSelection);
  }

  // Apply allowMulti constraint
  const finalIds = element.allowMulti ? selectedIds : selectedIds.slice(0, 1);

  return {
    isValid: true,
    type: TSurveyElementTypeEnum.PictureSelection,
    selectedIds: finalIds,
  };
};

/**
 * Main validation dispatcher
 * Routes to appropriate validator based on element type
 * Returns validation result with match data for transformers
 */
export const validateElement = (
  element: TSurveyElement,
  answer: string,
  language: string
): TValidationResult => {
  // Empty required fields are invalid
  if (element.required && (!answer || answer === "")) {
    return invalid(element.type);
  }

  try {
    switch (element.type) {
      case TSurveyElementTypeEnum.OpenText:
        return validateOpenText();
      case TSurveyElementTypeEnum.MultipleChoiceSingle:
        return validateMultipleChoiceSingle(element, answer, language);
      case TSurveyElementTypeEnum.MultipleChoiceMulti:
        return validateMultipleChoiceMulti(element, answer, language);
      case TSurveyElementTypeEnum.NPS:
        return validateNPS(answer);
      case TSurveyElementTypeEnum.Consent:
        return validateConsent(element, answer);
      case TSurveyElementTypeEnum.Rating:
      case TSurveyElementTypeEnum.CSAT:
      case TSurveyElementTypeEnum.CES:
        return validateRating(element, answer);
      case TSurveyElementTypeEnum.PictureSelection:
        return validatePictureSelection(element, answer);
      default:
        return invalid();
    }
  } catch {
    return invalid(element.type);
  }
};
