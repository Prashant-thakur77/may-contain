// One stylesheet for the whole app, written with token() so every colour and space follows the
// Jira theme (light, dark, high contrast). Fallbacks are the light-theme values.
import { token as t } from '@atlaskit/tokens';

const CONDENSED =
  '"Roboto Condensed", "Arial Narrow", "Helvetica Neue Condensed", "Liberation Sans Narrow", "Nimbus Sans Narrow", "Ubuntu Condensed", "DejaVu Sans Condensed", sans-serif';

const s = {
  text: t('color.text', '#172B4D'),
  subtle: t('color.text.subtle', '#44546F'),
  subtlest: t('color.text.subtlest', '#626F86'),
  inverse: t('color.text.inverse', '#FFFFFF'),
  link: t('color.link', '#0C66E4'),
  border: t('color.border', '#091E4224'),
  borderBold: t('color.border.bold', '#758195'),
  focus: t('color.border.focused', '#388BFF'),
  surface: t('elevation.surface', '#FFFFFF'),
  raised: t('elevation.surface.raised', '#FFFFFF'),
  sunken: t('elevation.surface.sunken', '#F7F8F9'),
  overlay: t('elevation.surface.overlay', '#FFFFFF'),
  shadowRaised: t('elevation.shadow.raised', '0px 1px 1px #091E4240, 0px 0px 1px #091E424F'),
  shadowOverlay: t('elevation.shadow.overlay', '0px 8px 12px #091E4226, 0px 0px 1px #091E424F'),
  neutral: t('color.background.neutral', '#091E420F'),
  neutralHover: t('color.background.neutral.hovered', '#091E4224'),
  neutralPressed: t('color.background.neutral.pressed', '#091E424F'),
  subtleHover: t('color.background.neutral.subtle.hovered', '#091E420F'),
  brand: t('color.background.brand.bold', '#0C66E4'),
  brandHover: t('color.background.brand.bold.hovered', '#0055CC'),
  brandPressed: t('color.background.brand.bold.pressed', '#09326C'),
  selected: t('color.background.selected', '#E9F2FF'),
  selectedText: t('color.text.selected', '#0C66E4'),
  selectedBorder: t('color.border.selected', '#0C66E4'),
  danger: t('color.text.danger', '#AE2E24'),
  dangerBg: t('color.background.danger', '#FFECEB'),
  dangerBold: t('color.background.danger.bold', '#C9372C'),
  dangerBoldHover: t('color.background.danger.bold.hovered', '#AE2E24'),
  dangerBorder: t('color.border.danger', '#E2483D'),
  dangerIcon: t('color.icon.danger', '#C9372C'),
  warning: t('color.text.warning', '#A54800'),
  warningBg: t('color.background.warning', '#FFF7D6'),
  warningBorder: t('color.border.warning', '#E56910'),
  warningIcon: t('color.icon.warning', '#E56910'),
  success: t('color.text.success', '#216E4E'),
  successBg: t('color.background.success', '#DCFFF1'),
  successBorder: t('color.border.success', '#22A06B'),
  successIcon: t('color.icon.success', '#22A06B'),
  info: t('color.text.information', '#0055CC'),
  infoBg: t('color.background.information', '#E9F2FF'),
  infoBorder: t('color.border.information', '#1D7AFC'),
  discovery: t('color.text.discovery', '#5E4DB2'),
  discoveryBg: t('color.background.discovery', '#F3F0FF'),
  yellowHl: t('color.background.accent.yellow.subtler', '#F8E6A0'),
  yellowHlStrong: t('color.background.accent.yellow.subtle', '#E2B203'),
  disabledText: t('color.text.disabled', '#091E424F'),
  disabledBg: t('color.background.disabled', '#091E4208'),
  input: t('color.background.input', '#FFFFFF'),
  inputHover: t('color.background.input.hovered', '#F7F8F9'),
  inputBorder: t('color.border.input', '#8590A2'),
  icon: t('color.icon', '#44546F'),
  iconSubtle: t('color.icon.subtle', '#626F86'),
  sp025: t('space.025', '2px'),
  sp050: t('space.050', '4px'),
  sp075: t('space.075', '6px'),
  sp100: t('space.100', '8px'),
  sp150: t('space.150', '12px'),
  sp200: t('space.200', '16px'),
  sp250: t('space.250', '20px'),
  sp300: t('space.300', '24px'),
  sp400: t('space.400', '32px'),
  sp500: t('space.500', '40px'),
  sp600: t('space.600', '48px'),
  r1: t('radius.small', '3px'),
  r2: t('radius.medium', '6px'),
  r3: t('radius.large', '8px'),
  rFull: t('radius.full', '9999px'),
  fBody: t('font.body', 'normal 400 14px/20px ui-sans-serif, -apple-system, BlinkMacSystemFont, "Segoe UI", Ubuntu, "Helvetica Neue", sans-serif'),
  fBodySmall: t('font.body.small', 'normal 400 12px/16px ui-sans-serif, -apple-system, BlinkMacSystemFont, "Segoe UI", Ubuntu, "Helvetica Neue", sans-serif'),
  fBodyLarge: t('font.body.large', 'normal 400 16px/24px ui-sans-serif, -apple-system, BlinkMacSystemFont, "Segoe UI", Ubuntu, "Helvetica Neue", sans-serif'),
  fH2xl: t('font.heading.xlarge', 'normal 653 29px/32px ui-sans-serif, -apple-system, BlinkMacSystemFont, "Segoe UI", Ubuntu, "Helvetica Neue", sans-serif'),
  fHl: t('font.heading.large', 'normal 653 24px/28px ui-sans-serif, -apple-system, BlinkMacSystemFont, "Segoe UI", Ubuntu, "Helvetica Neue", sans-serif'),
  fHm: t('font.heading.medium', 'normal 653 20px/24px ui-sans-serif, -apple-system, BlinkMacSystemFont, "Segoe UI", Ubuntu, "Helvetica Neue", sans-serif'),
  fHs: t('font.heading.small', 'normal 653 16px/20px ui-sans-serif, -apple-system, BlinkMacSystemFont, "Segoe UI", Ubuntu, "Helvetica Neue", sans-serif'),
  fHxs: t('font.heading.xsmall', 'normal 653 14px/16px ui-sans-serif, -apple-system, BlinkMacSystemFont, "Segoe UI", Ubuntu, "Helvetica Neue", sans-serif'),
  fHxxs: t('font.heading.xxsmall', 'normal 653 12px/16px ui-sans-serif, -apple-system, BlinkMacSystemFont, "Segoe UI", Ubuntu, "Helvetica Neue", sans-serif'),
  fMetric: t('font.metric.medium', 'normal 653 28px/32px ui-sans-serif, -apple-system, BlinkMacSystemFont, "Segoe UI", Ubuntu, "Helvetica Neue", sans-serif'),
  fCode: t('font.code', 'normal 400 0.875em/1 ui-monospace, Menlo, "Segoe UI Mono", "Ubuntu Mono", monospace'),
  wBold: t('font.weight.bold', '653'),
  wSemi: t('font.weight.semibold', '600'),
  wMedium: t('font.weight.medium', '500'),
};

export const tokens = s;

export const css = /* css */ `
:root { color-scheme: light dark; }
html, body { background: ${s.surface}; color: ${s.text}; }
body { margin: 0; font: ${s.fBody}; -webkit-font-smoothing: antialiased; }
* { box-sizing: border-box; }
.mc-root { color: ${s.text}; font: ${s.fBody}; }
.mc-sr-only { position: absolute !important; width: 1px; height: 1px; padding: 0; margin: -1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; border: 0; }
.mc-skip { position: absolute; left: ${s.sp100}; top: -40px; z-index: 10; background: ${s.overlay}; padding: ${s.sp100} ${s.sp150}; border-radius: ${s.r1}; box-shadow: ${s.shadowOverlay}; }
.mc-skip:focus { top: ${s.sp100}; }

.mc-root li + li { margin-top: 0; }
.mc-root dl, .mc-root dd { margin-left: 0; }
/* focus: one visible ring everywhere */
.mc-root :focus { outline: none; }
.mc-root :focus-visible { outline: 2px solid ${s.focus}; outline-offset: 2px; border-radius: ${s.r1}; }

a.mc-link, .mc-link { color: ${s.link}; text-decoration: none; cursor: pointer; background: none; border: 0; padding: 0; font: inherit; }
a.mc-link:hover, .mc-link:hover { text-decoration: underline; }
/* Links inside running text are underlined so they never rely on colour alone. */
a.mc-link, button.mc-link { text-decoration: underline; text-decoration-thickness: 1px; text-underline-offset: 2px; }
.mc-hold__title a.mc-link { text-decoration: none; }
.mc-hold__title a.mc-link:hover { text-decoration: underline; }
.mc-muted { color: ${s.subtlest}; }
.mc-subtle { color: ${s.subtle}; }
.mc-small { font: ${s.fBodySmall}; }
.mc-strong { font-weight: ${s.wBold}; }
.mc-mono { font: ${s.fCode}; }
.mc-nowrap { white-space: nowrap; }
.mc-row { display: flex; gap: ${s.sp100}; align-items: center; flex-wrap: wrap; }
.mc-row--between { justify-content: space-between; }
.mc-row--top { align-items: flex-start; }
.mc-stack { display: flex; flex-direction: column; gap: ${s.sp100}; }
.mc-stack--lg { gap: ${s.sp200}; }
.mc-stack--xl { gap: ${s.sp300}; }
.mc-stack--sm { gap: ${s.sp050}; }
.mc-grow { flex: 1 1 auto; min-width: 0; }
.mc-divider { border: 0; border-top: 1px solid ${s.border}; margin: ${s.sp200} 0; }

.mc-h1 { font: ${s.fHl}; margin: 0; color: ${s.text}; }
.mc-h2 { font: ${s.fHm}; margin: 0; color: ${s.text}; }
.mc-h3 { font: ${s.fHs}; margin: 0; color: ${s.text}; }
.mc-h4 { font: ${s.fHxs}; margin: 0; color: ${s.text}; }
.mc-eyebrow { font: ${s.fHxxs}; text-transform: uppercase; letter-spacing: 0.04em; color: ${s.subtlest}; margin: 0; }
.mc-p { margin: 0; }
.mc-lead { font: ${s.fBodyLarge}; color: ${s.subtle}; margin: 0; max-width: 68ch; }

/* buttons, Atlassian style */
.mc-btn { display: inline-flex; align-items: center; justify-content: center; gap: ${s.sp075}; min-height: 32px; padding: 0 ${s.sp150};
  border: 0; border-radius: ${s.r1}; background: ${s.neutral}; color: ${s.subtle}; font: ${s.fBody}; font-weight: ${s.wMedium};
  cursor: pointer; text-decoration: none; white-space: nowrap; transition: background 0.1s; }
.mc-btn:hover { background: ${s.neutralHover}; text-decoration: none; }
.mc-btn:active { background: ${s.neutralPressed}; }
.mc-btn[disabled], .mc-btn[aria-disabled='true'] { background: ${s.disabledBg}; color: ${s.disabledText}; cursor: not-allowed; }
.mc-btn--primary { background: ${s.brand}; color: ${s.inverse}; }
.mc-btn--primary:hover { background: ${s.brandHover}; }
.mc-btn--primary:active { background: ${s.brandPressed}; }
.mc-btn--danger { background: ${s.dangerBold}; color: ${s.inverse}; }
.mc-btn--danger:hover { background: ${s.dangerBoldHover}; }
.mc-btn--subtle { background: transparent; }
.mc-btn--subtle:hover { background: ${s.subtleHover}; }
.mc-btn--large { min-height: 40px; padding: 0 ${s.sp250}; font: ${s.fBodyLarge}; font-weight: ${s.wSemi}; }
.mc-btn--small { min-height: 24px; padding: 0 ${s.sp100}; font: ${s.fBodySmall}; font-weight: ${s.wMedium}; }
.mc-btn svg { flex: none; }

/* form fields */
.mc-field { display: flex; flex-direction: column; gap: ${s.sp050}; }
.mc-label { font: ${s.fHxxs}; color: ${s.subtle}; }
.mc-help { font: ${s.fBodySmall}; color: ${s.subtlest}; }
.mc-error-text { font: ${s.fBodySmall}; color: ${s.danger}; }
.mc-input, .mc-textarea, .mc-select { width: 100%; font: ${s.fBody}; color: ${s.text}; background: ${s.input};
  border: 1px solid ${s.inputBorder}; border-radius: ${s.r1}; padding: ${s.sp075} ${s.sp100}; min-height: 32px; }
.mc-input:hover, .mc-textarea:hover, .mc-select:hover { background: ${s.inputHover}; }
.mc-root .mc-input:focus-visible, .mc-root .mc-textarea:focus-visible, .mc-root .mc-select:focus-visible { outline: 2px solid ${s.focus}; outline-offset: -1px; border-color: transparent; }
.mc-textarea { resize: vertical; line-height: 20px; }
.mc-input--mono { font: ${s.fCode}; font-size: 13px; }
.mc-check { display: inline-flex; gap: ${s.sp100}; align-items: flex-start; cursor: pointer; }
.mc-check input { width: 16px; height: 16px; margin: 2px 0 0; accent-color: ${s.brand}; }

/* lozenges */
.mc-loz { display: inline-flex; align-items: center; gap: ${s.sp050}; padding: 0 ${s.sp050}; border-radius: ${s.r1};
  font: ${s.fHxxs}; text-transform: uppercase; line-height: 16px; white-space: nowrap; background: ${s.neutral}; color: ${s.subtle}; }
.mc-loz--danger { background: ${s.dangerBg}; color: ${s.danger}; }
.mc-loz--warning { background: ${s.warningBg}; color: ${s.warning}; }
.mc-loz--success { background: ${s.successBg}; color: ${s.success}; }
.mc-loz--info { background: ${s.infoBg}; color: ${s.info}; }
.mc-loz--discovery { background: ${s.discoveryBg}; color: ${s.discovery}; }

/* allergen chip: neutral, icon + word, never colour alone */
.mc-chip { display: inline-flex; align-items: center; gap: ${s.sp050}; padding: ${s.sp025} ${s.sp100} ${s.sp025} ${s.sp075};
  border-radius: ${s.rFull}; background: ${s.neutral}; color: ${s.text}; font: ${s.fBodySmall}; font-weight: ${s.wSemi};
  border: 1px solid ${s.border}; white-space: nowrap; }
.mc-chip svg { color: ${s.icon}; }
.mc-chip--unknown { border-style: dashed; }

/* banners */
.mc-banner { display: flex; gap: ${s.sp100}; align-items: flex-start; padding: ${s.sp150} ${s.sp200}; border-radius: ${s.r1};
  background: ${s.neutral}; color: ${s.text}; }
.mc-banner svg { flex: none; margin-top: 2px; }
.mc-banner--warning { background: ${s.warningBg}; }
.mc-banner--warning > svg { color: ${s.warningIcon}; }
.mc-banner--danger { background: ${s.dangerBg}; }
.mc-banner--danger > svg { color: ${s.dangerIcon}; }
.mc-banner--success { background: ${s.successBg}; }
.mc-banner--success > svg { color: ${s.successIcon}; }
.mc-banner--info { background: ${s.infoBg}; }
.mc-banner--info > svg { color: ${s.infoBorder}; }
.mc-banner__title { font: ${s.fHxs}; margin: 0 0 ${s.sp025}; }

/* cards and sections */
.mc-card { background: ${s.raised}; border-radius: ${s.r2}; box-shadow: ${s.shadowRaised}; padding: ${s.sp200}; }
.mc-box { border: 1px solid ${s.border}; border-radius: ${s.r2}; padding: ${s.sp200}; background: ${s.surface}; }
.mc-sunken { background: ${s.sunken}; border-radius: ${s.r2}; padding: ${s.sp200}; }

/* tables */
.mc-table { width: 100%; border-collapse: collapse; font: ${s.fBody}; }
.mc-table th { text-align: left; font: ${s.fHxxs}; color: ${s.subtle}; padding: ${s.sp075} ${s.sp100}; border-bottom: 2px solid ${s.border}; vertical-align: bottom; }
.mc-table tbody th { font: ${s.fBody}; color: ${s.text}; border-bottom: 1px solid ${s.border}; vertical-align: top; padding: ${s.sp100}; }
.mc-table td { padding: ${s.sp100}; border-bottom: 1px solid ${s.border}; vertical-align: top; }
.mc-table td.mc-num, .mc-table th.mc-num { text-align: right; font-variant-numeric: tabular-nums; }
.mc-table caption { text-align: left; font: ${s.fHxs}; padding-bottom: ${s.sp100}; }
.mc-table-wrap { overflow-x: auto; }

/* global page shell */
.mc-shell { min-height: 100vh; background: ${s.surface}; }
.mc-header { border-bottom: 1px solid ${s.border}; background: ${s.surface}; position: sticky; top: 0; z-index: 5; }
.mc-header__inner { max-width: 1120px; margin: 0 auto; padding: ${s.sp150} ${s.sp300} 0; display: flex; flex-direction: column; gap: ${s.sp100}; }
.mc-brand { display: flex; align-items: center; gap: ${s.sp150}; color: ${s.text}; }
.mc-brand__name { font: ${s.fHm}; letter-spacing: -0.01em; }
.mc-brand__tag { font: ${s.fBodySmall}; color: ${s.subtlest}; }
.mc-tabs { display: flex; gap: ${s.sp050}; margin: 0; padding: 0; list-style: none; overflow-x: auto; }
.mc-tab { display: inline-flex; align-items: center; gap: ${s.sp075}; padding: ${s.sp100} ${s.sp100} ${s.sp100}; color: ${s.subtle}; font: ${s.fBody}; font-weight: ${s.wMedium};
  text-decoration: none; border: 0; background: none; cursor: pointer; border-bottom: 2px solid transparent; margin-bottom: -1px; white-space: nowrap; }
.mc-tab:hover { color: ${s.text}; border-bottom-color: ${s.borderBold}; }
.mc-tab[aria-current='page'] { color: ${s.selectedText}; border-bottom-color: ${s.selectedBorder}; }
.mc-tab__count { background: ${s.dangerBold}; color: ${s.inverse}; border-radius: ${s.rFull}; font: ${s.fHxxs}; padding: 0 ${s.sp075}; min-width: 20px; text-align: center; }
.mc-main { max-width: 1120px; margin: 0 auto; padding: ${s.sp300} ${s.sp300} ${s.sp600}; }
.mc-page-head { display: flex; justify-content: space-between; align-items: flex-end; gap: ${s.sp200}; flex-wrap: wrap; margin-bottom: ${s.sp300}; }

/* panel surfaces: compact, inside Jira */
.mc-panel { padding: ${s.sp100} ${s.sp025} ${s.sp200}; display: flex; flex-direction: column; gap: ${s.sp200}; }
.mc-panel--glance { padding: ${s.sp100}; gap: ${s.sp100}; }

/* start page */
.mc-hero { display: grid; grid-template-columns: minmax(0, 1.25fr) minmax(0, 1fr); gap: ${s.sp400}; align-items: start; }
@media (max-width: 860px) { .mc-hero { grid-template-columns: 1fr; } }
.mc-hero__title { font: ${s.fH2xl}; margin: 0; letter-spacing: -0.01em; }
.mc-steps { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; }
.mc-step { display: grid; grid-template-columns: 24px 1fr; gap: ${s.sp100}; padding: ${s.sp075} 0; align-items: start; color: ${s.subtlest}; }
.mc-step[data-state='doing'] { color: ${s.text}; font-weight: ${s.wSemi}; }
.mc-step[data-state='done'] { color: ${s.text}; }
.mc-step[data-state='error'] { color: ${s.danger}; }
.mc-step__icon { width: 20px; height: 20px; display: inline-flex; align-items: center; justify-content: center; margin-top: 0; }
.mc-step[data-state='done'] .mc-step__icon { color: ${s.successIcon}; }
.mc-step[data-state='skipped'] .mc-step__icon { color: ${s.iconSubtle}; }
.mc-step[data-state='doing'] .mc-step__icon { color: ${s.link}; }
.mc-spinner { width: 16px; height: 16px; border-radius: 50%; border: 2px solid ${s.neutralHover}; border-top-color: currentColor; animation: mc-spin 0.8s linear infinite; display: inline-block; }
@keyframes mc-spin { to { transform: rotate(360deg); } }
.mc-ready { display: flex; align-items: center; gap: ${s.sp100}; font: ${s.fHs}; color: ${s.success}; }
.mc-samples { display: grid; grid-template-columns: repeat(auto-fill, minmax(240px, 1fr)); gap: ${s.sp150}; }
.mc-samples--two { grid-template-columns: repeat(auto-fit, minmax(280px, 1fr)); align-items: start; }
.mc-checklist { list-style: none; margin: 0; padding: 0; display: grid; gap: ${s.sp100}; }
.mc-checklist__item { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; gap: ${s.sp150}; align-items: start; }
@media (max-width: 560px) { .mc-checklist__item { grid-template-columns: auto minmax(0, 1fr); } .mc-checklist__item > :last-child { grid-column: 2; justify-self: start; } }
.mc-people { list-style: none; margin: 0; padding: 0; display: flex; flex-wrap: wrap; gap: ${s.sp075}; }
.mc-sample { text-align: left; display: flex; flex-direction: column; gap: ${s.sp075}; padding: ${s.sp150}; border-radius: ${s.r2};
  border: 1px solid ${s.border}; background: ${s.raised}; color: ${s.text}; font: ${s.fBody}; cursor: pointer; }
.mc-sample:hover { background: ${s.subtleHover}; }
.mc-sample[aria-pressed='true'] { border-color: ${s.selectedBorder}; box-shadow: inset 0 0 0 1px ${s.selectedBorder}; background: ${s.selected}; }
.mc-sample__from { font: ${s.fBodySmall}; color: ${s.subtlest}; }
.mc-sample__expect { font: ${s.fBodySmall}; color: ${s.subtle}; }
.mc-note-preview { white-space: pre-wrap; font: ${s.fBodySmall}; font-family: inherit; color: ${s.subtle}; background: ${s.sunken}; border-radius: ${s.r1};
  padding: ${s.sp150}; max-height: 220px; overflow: auto; margin: 0; }

/* goods in: the photo beside the text read from it */
.mc-bag--photo { display: grid; grid-template-columns: minmax(0, 2fr) minmax(0, 3fr); gap: ${s.sp200}; align-items: start; }
.mc-bag__img { width: 100%; max-height: 360px; object-fit: contain; background: ${s.sunken}; border-radius: ${s.r1}; }
@media (max-width: 620px) { .mc-bag--photo { grid-template-columns: 1fr; } }

/* line plan: the run as a strip of jobs with the cleans between them */
.mc-run { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; }
.mc-run__row { display: flex; gap: ${s.sp150}; align-items: center; padding: ${s.sp150} ${s.sp100}; border-bottom: 1px solid ${s.border}; flex-wrap: wrap; }
.mc-run__n { width: 28px; height: 28px; border-radius: 50%; display: inline-flex; align-items: center; justify-content: center; flex: none; background: ${s.neutral}; font: ${s.fHxs}; }
.mc-run__name { font: ${s.fHxs}; }
.mc-run__chips { margin-top: ${s.sp050}; }
.mc-run__clean { padding: ${s.sp100} ${s.sp150}; background: ${s.warningBg}; color: ${s.warning}; border-left: 4px solid ${s.warningBorder}; font: ${s.fBody}; }
.mc-run__pick { border: 0; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(230px, 1fr)); gap: ${s.sp075}; }
.mc-check-label { display: flex; gap: ${s.sp075}; align-items: center; min-height: 28px; }
.mc-run__mins { max-width: 320px; }

/* hold drill */
.mc-stats { display: flex; flex-wrap: wrap; gap: ${s.sp300} ${s.sp500}; }
.mc-stats > div { display: flex; flex-direction: column; }
.mc-stats__n { font: ${s.fHl}; font-variant-numeric: tabular-nums; }

/* holds page */
.mc-filters { display: flex; gap: ${s.sp150}; flex-wrap: wrap; align-items: flex-end; margin-bottom: ${s.sp200}; }
.mc-filters .mc-field { min-width: 180px; }
.mc-holds { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: ${s.sp150}; }
.mc-hold { position: relative; display: grid; grid-template-columns: minmax(0, 1fr) minmax(280px, 360px); gap: ${s.sp200};
  padding: ${s.sp200} ${s.sp200} ${s.sp200} ${s.sp250}; background: ${s.raised}; border-radius: ${s.r2}; box-shadow: ${s.shadowRaised}; overflow: hidden; }
.mc-hold::before { content: ''; position: absolute; left: 0; top: 0; bottom: 0; width: 4px; background: ${s.dangerBold}; }
.mc-hold[data-kind='unknown']::before { background: ${s.warningBorder}; }
.mc-hold[data-state='awaiting_label']::before { background: ${s.borderBold}; }
@media (max-width: 820px) { .mc-hold { grid-template-columns: 1fr; } }
.mc-hold__title { font: ${s.fHs}; margin: 0; }
.mc-hold__meta { margin: 0; padding: 0; display: flex; gap: ${s.sp150}; flex-wrap: wrap; color: ${s.subtle}; font: ${s.fBodySmall}; }
.mc-hold__meta dt { color: ${s.subtlest}; }
.mc-hold__meta div { display: flex; gap: ${s.sp050}; }
.mc-hold__meta dd { margin: 0; color: ${s.text}; font-weight: ${s.wMedium}; }
.mc-hold--new { animation: mc-slide-in 260ms ease-out both; }
.mc-hold--new .mc-stamp { animation: mc-stamp-land 200ms cubic-bezier(.2,.9,.3,1.2) 120ms both; }
@keyframes mc-slide-in { from { opacity: 0; transform: translateY(-12px); } to { opacity: 1; transform: none; } }
@keyframes mc-stamp-land { from { opacity: 0; transform: rotate(-14deg) scale(1.15); } to { opacity: 1; transform: rotate(-7deg) scale(1); } }
.mc-passes { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: ${s.sp100}; }
.mc-pass { display: flex; gap: ${s.sp100}; align-items: flex-start; padding: ${s.sp100} ${s.sp150}; border-radius: ${s.r1}; background: ${s.sunken}; }
.mc-pass > svg { color: ${s.successIcon}; flex: none; margin-top: 2px; }
.mc-empty { display: flex; flex-direction: column; align-items: center; text-align: center; gap: ${s.sp150}; padding: ${s.sp500} ${s.sp300}; border: 1px dashed ${s.border}; border-radius: ${s.r3}; }
.mc-empty__icon { color: ${s.successIcon}; }

/* the stamp: red overprint */
.mc-stamp { display: inline-flex; align-items: center; justify-content: center; padding: ${s.sp025} ${s.sp100};
  border: 3px double ${s.dangerBorder}; color: ${s.danger}; border-radius: ${s.r1};
  font-family: ${CONDENSED}; font-stretch: condensed; font-weight: 800; font-size: 16px; line-height: 20px; letter-spacing: 0.08em;
  text-transform: uppercase; transform: rotate(-7deg); white-space: nowrap; user-select: none; background: ${s.surface}; }
.mc-stamp--warning { border-color: ${s.warningBorder}; color: ${s.warning}; }
.mc-stamp--success { border-color: ${s.successBorder}; color: ${s.success}; }
.mc-stamp--muted { border-color: ${s.borderBold}; color: ${s.subtle}; }
.mc-stamp--sm { font-size: 12px; line-height: 14px; border-width: 3px; padding: 1px ${s.sp075}; }

/* evidence card: a food packet's back panel */
.mc-ev { position: relative; border: 2px solid ${s.text}; border-radius: ${s.r1}; background: ${s.raised}; color: ${s.text};
  padding: ${s.sp150} ${s.sp150} ${s.sp100}; font: ${s.fBodySmall}; }
.mc-ev__stamp { position: absolute; top: ${s.sp100}; right: ${s.sp150}; }
.mc-ev__head { font-family: ${CONDENSED}; font-stretch: condensed; font-weight: 800; text-transform: uppercase; letter-spacing: 0.04em;
  font-size: 13px; line-height: 16px; display: flex; gap: ${s.sp100}; align-items: baseline; flex-wrap: wrap; padding-right: 110px; }
.mc-ev__quote::before, .mc-ev__quote::after { content: none; display: none; }
.mc-ev__quote { margin: ${s.sp100} 0 ${s.sp150}; padding: 0 0 0 ${s.sp150}; border-left: 3px solid ${s.borderBold}; font: ${s.fBody}; color: ${s.text}; }
.mc-ev__rule-thick { border: 0; border-top: 7px solid ${s.text}; margin: 0; }
.mc-ev__rule-mid { border: 0; border-top: 3px solid ${s.text}; margin: 0; }
.mc-ev__rule-thin { border: 0; border-top: 1px solid ${s.text}; margin: 0; }
.mc-ev__cols { display: grid; grid-template-columns: 1fr 1fr; }
.mc-ev__col { padding: ${s.sp100} ${s.sp150} ${s.sp150} 0; }
.mc-ev__col + .mc-ev__col { border-left: 1px solid ${s.text}; padding: ${s.sp100} 0 ${s.sp150} ${s.sp150}; }
@media (max-width: 520px) { .mc-ev__cols { grid-template-columns: 1fr; } .mc-ev__col + .mc-ev__col { border-left: 0; border-top: 1px solid ${s.text}; padding-left: 0; } }
.mc-ev__colhead { font-family: ${CONDENSED}; font-stretch: condensed; font-weight: 800; text-transform: uppercase; letter-spacing: 0.04em; font-size: 12px; margin: 0 0 ${s.sp050}; color: ${s.subtle}; }
.mc-ev__ing { margin: 0; text-transform: uppercase; font-size: 11.5px; line-height: 1.5; letter-spacing: 0.01em; }
.mc-ev__ing mark { color: inherit; background: none; }
.mc-ev__changed-old { background: ${s.neutral} !important; text-decoration: line-through; text-decoration-thickness: 1.5px; border-radius: 2px; }
.mc-ev__changed-new { background: ${s.yellowHl} !important; border-radius: 2px; box-shadow: 0 0 0 1px ${s.yellowHl}; }
.mc-ev__match { text-decoration: underline; text-decoration-thickness: 2.5px; text-underline-offset: 2px; text-decoration-color: ${s.dangerBorder}; font-weight: 800; }
.mc-ev__contains { display: grid; grid-template-columns: auto 1fr; gap: ${s.sp050} ${s.sp150}; padding: ${s.sp100} 0; align-items: baseline; }
.mc-ev__contains dt { font: ${s.fHxxs}; text-transform: uppercase; color: ${s.subtlest}; }
.mc-ev__contains dd { margin: 0; font-family: ${CONDENSED}; font-stretch: condensed; font-weight: 800; text-transform: uppercase; font-size: 16px; line-height: 20px; letter-spacing: 0.01em; }
.mc-ev__contains dd.mc-ev__printed { color: ${s.subtle}; }
.mc-ev__added { background: ${s.yellowHl}; border-radius: 2px; padding: 0 2px; }
.mc-ev__foot { padding-top: ${s.sp075}; font: ${s.fBodySmall}; color: ${s.subtle}; display: flex; flex-direction: column; gap: ${s.sp025}; }
.mc-ev__foot sup { font-weight: ${s.wBold}; }
.mc-ev__foot code { font: ${s.fCode}; font-size: 11px; }

/* answer panel */
.mc-question { font: ${s.fHs}; margin: 0; }
.mc-choices { border: 0; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: ${s.sp100}; }
@media (max-width: 560px) { .mc-choices { grid-template-columns: 1fr; } }
.mc-choice { display: flex; flex-direction: column; gap: ${s.sp025}; text-align: left; padding: ${s.sp100} ${s.sp150}; border-radius: ${s.r2};
  border: 1px solid ${s.border}; background: ${s.raised}; color: ${s.text}; font: ${s.fBody}; cursor: pointer; }
.mc-choice:hover { background: ${s.subtleHover}; }
.mc-choice[aria-pressed='true'], .mc-choice[data-checked='true'] { border-color: ${s.selectedBorder}; box-shadow: inset 0 0 0 1px ${s.selectedBorder}; background: ${s.selected}; }
label.mc-choice { flex-direction: row; align-items: flex-start; gap: ${s.sp100}; }
label.mc-choice > span { display: flex; flex-direction: column; gap: ${s.sp025}; }
.mc-choice__title { font-weight: ${s.wSemi}; }
.mc-choice__desc { font: ${s.fBodySmall}; color: ${s.subtle}; }
.mc-refusal { border-left: 4px solid ${s.dangerBorder}; background: ${s.dangerBg}; padding: ${s.sp150} ${s.sp200}; border-radius: ${s.r1}; display: flex; flex-direction: column; gap: ${s.sp100}; }
.mc-refusal__title { font: ${s.fHs}; color: ${s.danger}; margin: 0; display: flex; gap: ${s.sp075}; align-items: center; }
.mc-refusal__reason { font: ${s.fBodyLarge}; font-weight: ${s.wSemi}; margin: 0; }
.mc-history { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; }
.mc-history li { display: grid; grid-template-columns: 12px 1fr; gap: ${s.sp100}; padding: ${s.sp075} 0; }
.mc-history__dot { width: 8px; height: 8px; border-radius: 50%; margin-top: 6px; background: ${s.borderBold}; }
.mc-qr { display: flex; gap: ${s.sp200}; align-items: center; }
.mc-qr__img { background: #FFFFFF; padding: ${s.sp100}; border-radius: ${s.r2}; border: 1px solid ${s.border}; line-height: 0; flex: none; }
.mc-kv { display: grid; grid-template-columns: max-content 1fr; gap: ${s.sp050} ${s.sp200}; margin: 0; }
.mc-kv dt { color: ${s.subtlest}; font: ${s.fBodySmall}; padding-top: 2px; }
.mc-kv dd { margin: 0; }
.mc-section-title { display: flex; align-items: center; justify-content: space-between; gap: ${s.sp100}; }

/* change panel */
.mc-note { white-space: pre-wrap; font: ${s.fBody}; line-height: 22px; background: ${s.sunken}; border-radius: ${s.r2}; padding: ${s.sp150} ${s.sp200}; margin: 0; overflow-wrap: anywhere; }
.mc-note mark { background: ${s.yellowHl}; color: inherit; border-radius: 2px; padding: 1px 0; transition: background 0.12s, box-shadow 0.12s; }
.mc-note mark[data-active='true'] { background: ${s.yellowHlStrong}; box-shadow: 0 0 0 2px ${s.yellowHlStrong}; color: ${t('color.text.accent.yellow.bolder', '#533F04')}; }
.mc-fields { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; }
.mc-fieldrow { display: grid; grid-template-columns: minmax(110px, 0.7fr) minmax(0, 1.3fr) auto; gap: ${s.sp150}; padding: ${s.sp075} ${s.sp100}; border-radius: ${s.r1}; align-items: start; }
.mc-fieldrow:hover, .mc-fieldrow[data-active='true'] { background: ${s.subtleHover}; }
.mc-fieldrow__quote { font: ${s.fBodySmall}; color: ${s.subtlest}; }
.mc-diff { display: flex; gap: ${s.sp100}; flex-wrap: wrap; align-items: center; }
.mc-diff__arrow { color: ${s.subtlest}; }
.mc-timeline { list-style: none; margin: 0; padding: 0; position: relative; }
.mc-timeline li { display: grid; grid-template-columns: 16px 110px 1fr; gap: ${s.sp100}; padding: ${s.sp050} 0; align-items: baseline; }
.mc-timeline__dot { width: 8px; height: 8px; border-radius: 50%; background: ${s.successIcon}; margin-top: 4px; }
.mc-timeline li[data-latest='true'] .mc-timeline__dot { background: ${s.link}; box-shadow: 0 0 0 3px ${s.selected}; }

/* glance */
.mc-glance { display: flex; flex-direction: column; gap: ${s.sp075}; }
.mc-glance__line { display: flex; gap: ${s.sp075}; align-items: center; font-weight: ${s.wSemi}; }
.mc-glance__line svg { flex: none; }
.mc-glance[data-status='held'] .mc-glance__line { color: ${s.danger}; }
.mc-glance[data-status='clear'] .mc-glance__line { color: ${s.success}; }

/* results */
.mc-metrics { display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: ${s.sp150}; }
.mc-metric { padding: ${s.sp150} ${s.sp200}; border-radius: ${s.r2}; background: ${s.sunken}; display: flex; flex-direction: column; gap: ${s.sp050}; }
.mc-metric__value { font: ${s.fMetric}; font-variant-numeric: tabular-nums; }
.mc-metric__label { font: ${s.fBodySmall}; color: ${s.subtle}; }
.mc-bars { display: flex; flex-direction: column; gap: ${s.sp075}; }
.mc-bar { display: grid; grid-template-columns: minmax(120px, 190px) 1fr 72px; gap: ${s.sp100}; align-items: center; font: ${s.fBodySmall}; }
.mc-bar__val { text-align: right; font-variant-numeric: tabular-nums; font-weight: ${s.wSemi}; }
.mc-bar svg { width: 100%; height: 14px; display: block; }
.mc-bar__track { fill: ${s.neutral}; }
.mc-bar__fill { fill: ${s.borderBold}; }
.mc-bar__fill--ours { fill: ${s.brand}; }
.mc-bar__fill--alt { fill: ${t('color.background.accent.gray.bolder', '#626F86')}; }
.mc-grid-2 { display: grid; grid-template-columns: repeat(auto-fit, minmax(320px, 1fr)); gap: ${s.sp300}; }
.mc-legend { display: flex; gap: ${s.sp200}; flex-wrap: wrap; font: ${s.fBodySmall}; color: ${s.subtle}; }
.mc-legend span::before { content: ''; display: inline-block; width: 10px; height: 10px; border-radius: 2px; margin-right: ${s.sp050}; vertical-align: -1px; background: ${s.borderBold}; }
.mc-legend .mc-legend--ours::before { background: ${s.brand}; }

/* settings */
.mc-settings { display: grid; grid-template-columns: minmax(0, 1fr); gap: ${s.sp300}; max-width: 880px; }
.mc-form-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: ${s.sp200}; }
.mc-checks { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: ${s.sp050}; }
.mc-checks li { display: grid; grid-template-columns: 20px 160px 1fr; gap: ${s.sp100}; align-items: start; padding: ${s.sp075} 0; border-bottom: 1px solid ${s.border}; }
.mc-check-ok { color: ${s.successIcon}; } .mc-check-warn { color: ${s.warningIcon}; } .mc-check-fail { color: ${s.dangerIcon}; }

.mc-mock-frame { max-width: 760px; margin: ${s.sp300} auto; padding: ${s.sp200}; border: 1px solid ${s.border}; border-radius: ${s.r3}; background: ${s.surface}; }
.mc-mock-frame--glance { max-width: 360px; }
.mc-mock-frame__label { font: ${s.fBodySmall}; color: ${s.subtlest}; margin: 0 0 ${s.sp100}; display: flex; gap: ${s.sp100}; align-items: center; }


/* registers: label check, matrix, statements, audit, import */
.mc-checks-list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: ${s.sp150}; }
.mc-check { border: 1px solid ${s.border}; border-left: 4px solid ${s.successBorder}; border-radius: ${s.r2}; padding: ${s.sp150} ${s.sp200}; background: ${s.surface}; display: flex; flex-direction: column; gap: ${s.sp100}; }
.mc-check--red { border-left-color: ${s.dangerBorder}; }
.mc-check--amber { border-left-color: ${s.warningBorder}; }
.mc-check__lines { padding: 0; }
.mc-findings { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: ${s.sp100}; }
.mc-findings--tight { margin-top: ${s.sp075}; gap: ${s.sp050}; }
.mc-finding { display: grid; grid-template-columns: 20px 1fr; gap: ${s.sp100}; align-items: start; }
.mc-finding__icon { padding-top: 1px; display: inline-flex; }
.mc-finding--red .mc-finding__icon { color: ${s.dangerIcon}; }
.mc-finding--amber .mc-finding__icon { color: ${s.warningIcon}; }
.mc-finding--info .mc-finding__icon { color: ${s.iconSubtle}; }
.mc-match { background: ${s.yellowHl}; color: ${s.text}; border-radius: ${s.r1}; padding: 0 2px; text-decoration: underline; text-underline-offset: 2px; }
.mc-status { white-space: nowrap; font-weight: ${s.wBold}; }
.mc-warning-text { color: ${s.warning}; }
.mc-subnav { display: flex; gap: ${s.sp050}; flex-wrap: wrap; }
.mc-tabs .mc-tab-sep { width: 1px; background: ${s.border}; margin: ${s.sp100} ${s.sp050}; }
.mc-matrix { border-collapse: separate; border-spacing: 0; font: ${s.fBodySmall}; }
.mc-matrix th, .mc-matrix td { border-bottom: 1px solid ${s.border}; padding: ${s.sp050} ${s.sp075}; text-align: center; vertical-align: middle; }
.mc-matrix thead th { position: sticky; top: 0; background: ${s.surface}; font: ${s.fHxxs}; color: ${s.subtle}; vertical-align: bottom; }
.mc-matrix tbody th { text-align: left; font: ${s.fBodySmall}; color: ${s.text}; position: sticky; left: 0; background: ${s.surface}; min-width: 180px; }
.mc-cell { display: inline-flex; align-items: center; justify-content: center; min-width: 28px; min-height: 24px; border-radius: ${s.r1}; font-weight: ${s.wBold}; border: 1px solid transparent; background: none; cursor: pointer; font: inherit; font-weight: ${s.wBold}; padding: 0 ${s.sp050}; }
.mc-cell--contains { background: ${s.dangerBg}; color: ${s.danger}; border-color: ${s.dangerBorder}; }
.mc-cell--may_contain { background: ${s.warningBg}; color: ${s.warning}; border-color: ${s.warningBorder}; }
.mc-cell--unknown { background: ${s.discoveryBg}; color: ${s.discovery}; border-style: dashed; border-color: ${s.discovery}; }
.mc-cell--none { color: ${s.subtlest}; cursor: default; }
.mc-cell[aria-pressed='true'] { outline: 2px solid ${s.focus}; outline-offset: 1px; }
.mc-list { margin: 0; padding-left: ${s.sp250}; }
.mc-list li { margin: ${s.sp050} 0; }
.mc-why { border: 1px solid ${s.border}; border-radius: ${s.r2}; padding: ${s.sp150}; background: ${s.sunken}; }
.mc-qa td:nth-child(2) { white-space: nowrap; font-weight: ${s.wBold}; }
.mc-errors li { margin: 0 0 ${s.sp050}; }
.mc-dropzone { border: 2px dashed ${s.borderBold}; border-radius: ${s.r2}; padding: ${s.sp200}; background: ${s.sunken}; }
@media print {
  .mc-header, .mc-noprint, .mc-skip, .mc-filters { display: none !important; }
  .mc-main { max-width: none; padding: 0; }
  .mc-check, .mc-matrix tbody th, .mc-matrix thead th { position: static; }
}

@media (prefers-reduced-motion: reduce) {
  .mc-hold--new, .mc-hold--new .mc-stamp { animation: none !important; }
  .mc-spinner { animation-duration: 2.4s; }
  * { transition: none !important; }
}
`;

let injected = false;
export function injectStyles() {
  if (injected || typeof document === 'undefined') return;
  injected = true;
  const el = document.createElement('style');
  el.setAttribute('data-mc', '');
  el.textContent = css;
  document.head.appendChild(el);
}
