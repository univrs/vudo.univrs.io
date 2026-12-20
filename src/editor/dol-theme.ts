/**
 * VUDO Monaco Editor Theme: DOL on ivory, in the Nexus palette.
 */

import type { editor } from 'monaco-editor';

export const vudoTheme: editor.IStandaloneThemeData = {
  base: 'vs',
  inherit: true,
  rules: [
    // Keywords
    { token: 'keyword', foreground: '0B1F44', fontStyle: 'bold' },
    { token: 'keyword.control', foreground: '0B1F44', fontStyle: 'bold' },
    { token: 'keyword.operator', foreground: '7D6530' },
    { token: 'keyword.other', foreground: '0B1F44' },

    // Types
    { token: 'type', foreground: '2D5FB4' },
    { token: 'type.identifier', foreground: '2D5FB4' },
    { token: 'support.type', foreground: '2D5FB4' },
    { token: 'entity.name.type', foreground: '2D5FB4' },
    { token: 'entity.name.class', foreground: '2D5FB4', fontStyle: 'bold' },
    { token: 'entity.name.interface', foreground: '2D5FB4' },
    { token: 'storage.type', foreground: '2D5FB4' },

    // Strings
    { token: 'string', foreground: '1E6B47' },
    { token: 'string.quoted', foreground: '1E6B47' },
    { token: 'string.template', foreground: '1E6B47' },
    { token: 'string.escape', foreground: '1E6B47' },
    { token: 'string.regex', foreground: 'C0612B' },

    // Numbers
    { token: 'number', foreground: '8A2F4F' },
    { token: 'number.hex', foreground: '8A2F4F' },
    { token: 'number.float', foreground: '8A2F4F' },
    { token: 'constant.numeric', foreground: '8A2F4F' },

    // Comments
    { token: 'comment', foreground: '6B7280', fontStyle: 'italic' },
    { token: 'comment.line', foreground: '6B7280', fontStyle: 'italic' },
    { token: 'comment.block', foreground: '6B7280', fontStyle: 'italic' },
    { token: 'comment.documentation', foreground: '34466B', fontStyle: 'italic' },

    // Operators
    { token: 'operator', foreground: '7D6530' },
    { token: 'delimiter', foreground: '34466B' },
    { token: 'delimiter.bracket', foreground: '34466B' },
    { token: 'delimiter.parenthesis', foreground: '34466B' },
    { token: 'delimiter.square', foreground: '34466B' },
    { token: 'delimiter.curly', foreground: '34466B' },

    // Functions
    { token: 'function', foreground: '6A4FB0' },
    { token: 'entity.name.function', foreground: '6A4FB0' },
    { token: 'support.function', foreground: '6A4FB0' },
    { token: 'meta.function-call', foreground: '6A4FB0' },

    // Variables
    { token: 'variable', foreground: '0B1F44' },
    { token: 'variable.parameter', foreground: '0B1F44' },
    { token: 'variable.other', foreground: '0B1F44' },
    { token: 'identifier', foreground: '0B1F44' },

    // Constants
    { token: 'constant', foreground: '8A2F4F' },
    { token: 'constant.language', foreground: '0B1F44' },
    { token: 'constant.character', foreground: '1E6B47' },

    // Punctuation
    { token: 'punctuation', foreground: '34466B' },
    { token: 'meta.brace', foreground: '34466B' },

    // Tags (for markup languages)
    { token: 'tag', foreground: '0B1F44' },
    { token: 'tag.attribute.name', foreground: '2D5FB4' },
    { token: 'tag.attribute.value', foreground: '1E6B47' },

    // Annotations/Decorators
    { token: 'annotation', foreground: '2D5FB4' },
    { token: 'meta.decorator', foreground: '2D5FB4' },

    // Invalid/Error
    { token: 'invalid', foreground: 'A12C2C', fontStyle: 'underline' },
    { token: 'invalid.illegal', foreground: 'A12C2C', fontStyle: 'underline' },

    // DOL-specific tokens
    { token: 'dol.domain', foreground: '0B1F44', fontStyle: 'bold' },
    { token: 'dol.entity', foreground: '2D5FB4' },
    { token: 'dol.property', foreground: '0B1F44' },
    { token: 'dol.relationship', foreground: '7D6530' },
    { token: 'dol.constraint', foreground: '6A4FB0' },
    { token: 'dol.annotation', foreground: '6B7280', fontStyle: 'italic' },
  ],

  // Everything not listed keeps Monaco's light default.
  colors: {
    'editor.background': '#FBFAF6',
    'editor.foreground': '#0B1F44',
    'editorCursor.foreground': '#0B1F44',
    'editor.lineHighlightBackground': '#F3EFE4',
    'editor.lineHighlightBorder': '#00000000',
    'editor.selectionBackground': '#C9B37E66',
    'editor.inactiveSelectionBackground': '#C9B37E33',
    'editor.findMatchBackground': '#C9B37E99',
    'editor.findMatchHighlightBackground': '#C9B37E4D',
    'editorBracketMatch.background': '#C9B37E33',
    'editorBracketMatch.border': '#C9B37E',
    'editorLineNumber.foreground': '#6B7280',
    'editorLineNumber.activeForeground': '#0B1F44',
    'editorGutter.background': '#FBFAF6',
    'editorIndentGuide.background1': '#E6DFCB',
    'editorIndentGuide.activeBackground1': '#C9B37E',
    'scrollbarSlider.background': '#DDD3B880',
    'scrollbarSlider.hoverBackground': '#DDD3B8',
    'scrollbarSlider.activeBackground': '#C9B37E',
    'minimap.background': '#FBFAF6',
    'editorError.foreground': '#A12C2C',
    'editorWarning.foreground': '#8A5A00',
    'editorInfo.foreground': '#2D5FB4',
    'editorWidget.background': '#F8F7F2',
    'editorWidget.border': '#DDD3B8',
    'editorSuggestWidget.selectedBackground': '#F3EFE4',
    'editorSuggestWidget.selectedForeground': '#0B1F44',
    'focusBorder': '#C9B37E',
    'input.border': '#DDD3B8',
  },
};

/**
 * Register the VUDO theme with Monaco Editor
 * @param monaco - Monaco editor instance
 */
export function registerVudoTheme(monaco: typeof import('monaco-editor')): void {
  monaco.editor.defineTheme('vudo', vudoTheme);
}

/**
 * Apply the VUDO theme to an editor instance
 * @param editor - Monaco editor instance
 */
export function applyVudoTheme(editor: editor.IStandaloneCodeEditor): void {
  editor.updateOptions({ theme: 'vudo' });
}

export default vudoTheme;
