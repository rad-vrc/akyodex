/**
 * Bulk assignment of categories to Akyo (admin "Categories" tab, phase 3).
 *
 * The admin picks a set S of categories (AND) and a direction. An Akyo is "selected" when it
 * carries every token in S. Attaching gives an Akyo the missing tokens of S together with
 * their ancestors (a child implies its parent); detaching takes every token of S away
 * together with its descendants (removing a parent removes its children).
 * Changes are staged as the same PendingAkyoUpdate the edit tab commits in one batch.
 *
 * **方向はカードの状態ではなくモードで決まる。** 以前は 1 クリックのトグルで、既に持って
 * いる Akyo を押すと外れた。既に持っているカードは最初から選択状態で表示されるので、
 * 自分でいま選んだカードと見分けが付かず、付ける作業の途中で押すと警告も無く外れて、
 * 外れたことにも気づけなかった（2026-09-10、#0926 が対応機種/PC を失った）。
 */

import { EDIT_FIELD_NAMES, getAkyoEditFields, sameAkyoEditFields, type AkyoEditFields, type PendingAkyoUpdate } from './akyo-edit-fields';
import { ACHROMATIC, isSelfOrDescendant, requiresAchromatic, splitCategoryCell, withAncestors, withRequiredColors } from './category-operations';
import type { AkyoData } from '@/types/akyo';

/** 付ける（既定）か、外すか。押したカードの状態では決めない */
export type CategoryAssignMode = 'attach' | 'detach';

export function hasAllCategories(tokens: string[], selected: string[]): boolean {
  return selected.length > 0 && selected.every((path) => tokens.includes(path));
}

export function applyCategories(
  tokens: string[],
  selected: string[],
  mode: CategoryAssignMode,
): string[] {
  if (selected.length === 0) return tokens;
  if (mode === 'detach') {
    const keep = (token: string) => !selected.some(path => isSelfOrDescendant(token, path));
    const remaining = tokens.filter(keep);
    // A blocked removal must not move the required tag to the end and stage an edit.
    if (selected.includes(ACHROMATIC) && tokens.includes(ACHROMATIC) && requiresAchromatic(remaining)) {
      return tokens.filter(token => token === ACHROMATIC || keep(token));
    }
    return withRequiredColors(remaining);
  }
  return withRequiredColors(withAncestors([...tokens, ...selected]));
}

/**
 * そのモードで、この Akyo は実際に変わるか。変わらないカードは押させない。
 *
 * 判定は `stageCategoryUpdate` と同じ基準（`sameAkyoEditFields`）で行う。トークン列の
 * 単純比較にすると、祖先を補うだけの差（`動物/うま` に `動物` を足す等）で「変わる」と
 * 答えてしまい、押せるのに `stageCategoryUpdate` が null を返して何も起きないカードが
 * できる。押しても何も起きないカードを無くすのがこの関数の目的なので、基準を揃える。
 */
export function changesUnderMode(
  tokens: string[],
  selected: string[],
  mode: CategoryAssignMode,
): boolean {
  const next = applyCategories(tokens, selected, mode);
  return !sameAkyoEditFields(
    { ...EMPTY_EDIT_FIELDS, category: tokens.join(',') },
    { ...EMPTY_EDIT_FIELDS, category: next.join(',') },
  );
}

/** カテゴリだけを比べるための土台。他の項目は同じ値を入れて差を出さない */
const EMPTY_EDIT_FIELDS = Object.fromEntries(
  EDIT_FIELD_NAMES.map((name: string) => [name, '']),
) as AkyoEditFields;

export function categoriesOf(akyo: AkyoData): string[] {
  return splitCategoryCell(akyo.category || akyo.attribute || '');
}

/**
 * Stage the next category list for an Akyo. Returns null when the result equals the
 * original (the pending entry should be dropped), otherwise the pending update to keep.
 */
export function stageCategoryUpdate(
  base: AkyoData,
  previous: PendingAkyoUpdate | undefined,
  nextTokens: string[],
): PendingAkyoUpdate | null {
  const original = previous?.original ?? getAkyoEditFields(base);
  const changes = { ...original, category: nextTokens.join(',') };
  return sameAkyoEditFields(original, changes) ? null : { original, changes };
}
