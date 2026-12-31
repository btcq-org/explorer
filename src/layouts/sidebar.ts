import type { NavGroup, NavLink, NavSectionTitle } from './types';

/**
 * Names for the parts of the sidebar that src/style-overrides.css hides.
 * They're set as `data-nav`, so restyling the sidebar can't bring them back.
 */
export const HIDDEN_NAV = [
  'brand',
  'ecosystem',
  'favorite',
  'all-blockchains',
  'tools-and-links',
] as const;
export type NavHook = (typeof HIDDEN_NAV)[number];

/** The hook of an item of useBlockchain().computedChainMenu, if it has one. */
export function navHook(
  item: NavGroup | NavLink | NavSectionTitle
): NavHook | undefined {
  if ('heading' in item)
    return item.heading === 'Ecosystem' ? 'ecosystem' : undefined;
  if ('children' in item)
    return item.title === 'Favorite' ? 'favorite' : undefined;
  const to = item.to;
  return to && typeof to === 'object' && 'path' in to && to.path === '/'
    ? 'all-blockchains'
    : undefined;
}
