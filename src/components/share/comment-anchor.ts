export type CommentAnchor = {
  blockId: string | null;
  text: string;
};

export type CommentMark = {
  id: string;
  blockId: string | null;
  text: string;
};

/** Dispatched by the share view when a reader selects text to comment on. */
export const SHARE_COMMENT_EVENT = "lumen:share-comment-selection";

/** Dispatched by the comment list when a reader clicks a quoted comment. */
export const SHARE_COMMENT_FOCUS_EVENT = "lumen:share-comment-focus";

/** Dispatched by the comment list when the set of anchored comments changes. */
export const SHARE_COMMENT_MARKS_EVENT = "lumen:share-comment-marks";

/** Dispatched by the share view when a reader clicks commented text. */
export const SHARE_COMMENT_SELECT_EVENT = "lumen:share-comment-select";

export function emitCommentAnchor(anchor: CommentAnchor): void {
  window.dispatchEvent(
    new CustomEvent<CommentAnchor>(SHARE_COMMENT_EVENT, { detail: anchor }),
  );
}

export function focusCommentAnchor(anchor: CommentAnchor): void {
  window.dispatchEvent(
    new CustomEvent<CommentAnchor>(SHARE_COMMENT_FOCUS_EVENT, { detail: anchor }),
  );
}

let latestMarks: CommentMark[] = [];

export function emitCommentMarks(marks: CommentMark[]): void {
  latestMarks = marks;
  window.dispatchEvent(
    new CustomEvent<CommentMark[]>(SHARE_COMMENT_MARKS_EVENT, { detail: marks }),
  );
}

/** Latest marks, for views that mount after the list already emitted. */
export function currentCommentMarks(): CommentMark[] {
  return latestMarks;
}

export function selectComment(id: string): void {
  window.dispatchEvent(
    new CustomEvent<string>(SHARE_COMMENT_SELECT_EVENT, { detail: id }),
  );
}
