// IDE 亮色代码主题：与 @uiw/codemirror-theme-material（暗色）同一套 lezer 语义标签
// 映射，色相一致、按浅底加深。底色/前景色走主题预设的 --ui-code-* 变量，
// 随主题预设切换（对应 presets.js 里 codeTheme: 'light' 的预设）。
import { tags as t } from '@lezer/highlight';
import { createTheme } from '@uiw/codemirror-themes';

export const materialLight = createTheme({
  theme: 'light',
  settings: {
    background: 'var(--ui-code-background-color, #f1f5f9)',
    foreground: 'var(--ui-code-text-color, #0f172a)',
    caret: '#0f172a',
    selection: 'rgba(47, 111, 232, 0.16)',
    selectionMatch: 'rgba(47, 111, 232, 0.16)',
    gutterBackground: 'var(--ui-code-background-color, #f1f5f9)',
    gutterForeground: 'var(--ui-muted-text-color, #90a0b7)',
    gutterBorder: 'transparent',
    lineHighlight: 'rgba(120, 130, 150, 0.10)',
  },
  styles: [
    { tag: t.keyword, color: '#9c16b3' },
    { tag: [t.name, t.deleted, t.character, t.macroName], color: '#0e93a4' },
    { tag: [t.propertyName], color: '#a88400' },
    { tag: [t.variableName], color: 'var(--ui-code-text-color, #0f172a)' },
    { tag: [t.function(t.variableName)], color: '#0e93a4' },
    { tag: [t.labelName], color: '#9c16b3' },
    { tag: [t.color, t.constant(t.name), t.standard(t.name)], color: '#a88400' },
    { tag: [t.definition(t.name), t.separator], color: '#d81b60' },
    { tag: [t.brace], color: '#9c16b3' },
    { tag: [t.annotation], color: '#e0344e' },
    { tag: [t.number, t.changed, t.modifier, t.self, t.namespace], color: '#e08e00' },
    { tag: [t.typeName, t.className], color: '#e08e00' },
    { tag: [t.operator, t.operatorKeyword], color: '#3d5ccc' },
    { tag: [t.tagName], color: '#2e7d32' },
    { tag: [t.squareBracket], color: '#e0344e' },
    { tag: [t.angleBracket], color: '#5f6b76' },
    { tag: [t.attributeName], color: 'var(--ui-code-text-color, #0f172a)' },
    { tag: [t.regexp], color: '#e0344e' },
    { tag: [t.quote], color: '#2e7d32' },
    { tag: [t.string], color: '#558b2f' },
    { tag: [t.url, t.escape, t.special(t.string)], color: '#a88400' },
    { tag: [t.meta], color: '#5f6b76' },
    { tag: [t.comment], color: '#5f6b76', fontStyle: 'italic' },
    { tag: t.monospace, color: 'var(--ui-code-text-color, #0f172a)' },
    { tag: t.strong, fontWeight: 'bold', color: '#e0344e' },
    { tag: t.emphasis, fontStyle: 'italic', color: '#558b2f' },
    { tag: t.strikethrough, textDecoration: 'line-through' },
    { tag: [t.heading, t.heading1, t.heading2, t.heading3, t.heading4, t.heading5, t.heading6], fontWeight: 'bold', color: '#a88400' },
    { tag: [t.atom, t.bool, t.special(t.variableName)], color: '#0e93a4' },
    { tag: [t.processingInstruction, t.inserted], color: '#e0344e' },
    { tag: [t.contentSeparator], color: '#0e93a4' },
    { tag: t.invalid, color: '#5f6b76', borderBottom: '1px dotted #e0344e' },
  ],
});
