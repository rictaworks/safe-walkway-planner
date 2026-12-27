/**
 * Keys of src/i18n/en.json that no screen reads yet. Each one waits for a screen or a message
 * that does not show it. The list is reviewed: a key leaves it when a screen reads it, and a new
 * key that nothing reads fails the check. Removing an entry here needs the screen work first.
 */
export const UNUSED_TEXT_ALLOWED: Readonly<Record<string, string>> = {
  "inspect.due": "The check page does not show the due line yet.",
  "inspect.startedNote": "The check page does not show the start note yet.",
  "site.siteName": "The site form does not show a site name field.",
  "site.roadsideParking": "The site form does not show a roadside parking field.",
  "evaluate.needs.shelvesNote": "The evaluate page does not show the shelf note.",
  "evaluate.measures.inPlan": "The evaluate page does not show the in-plan status of a measure.",
  "evaluate.measures.notInPlan": "The evaluate page does not show the not-in-plan status of a measure.",
  "evaluate.signs.facingPedestrians": "The evaluate page does not show the facing-pedestrians line.",
  "evaluate.signs.notPlaced": "The evaluate page does not show the not-placed sign line.",
  "evaluate.submit.blockedMeasures": "The submit block names only the blocked state, not the missing measures.",
  "evaluate.submit.blockedSigns": "The submit block names only the blocked state, not the sign problems.",
  "review.vehicles": "The review page does not show the width kept for vehicles.",
  "history.noCheck": "The history page uses the status words for a day without a check.",
  "history.worksStarted": "The history page does not mark the day the works started.",
  "notice.aboutHeading": "The notice page has no About block.",
  "notice.aboutText": "The notice page has no About block.",
  "notice.stopNoDetourHeading": "The notice page shows the staff notice from common.staffNotice instead.",
  "settings.aboutHeading": "The settings page has no About block.",
  "settings.aboutText": "The settings page has no About block.",
};
