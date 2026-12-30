import Editor, { Monaco } from '@monaco-editor/react';
import { dolLanguageConfig, dolTokensProvider, DOL_LANGUAGE_ID } from '../../editor/dol-language';
import { vudoTheme, vudoDarkTheme } from '../../editor/dol-theme';
import { useTheme } from '../../lib/useTheme';
import editorCounterDol from '../../dol-examples/editor-counter.dol?raw';

interface DOLEditorProps {
  value: string;
  onChange: (value: string) => void;
}

const DEFAULT_CODE = editorCounterDol;

export function DOLEditor({ value, onChange }: DOLEditorProps) {
  const theme = useTheme();
  const handleEditorWillMount = (monaco: Monaco) => {
    // Register DOL language
    monaco.languages.register({ id: DOL_LANGUAGE_ID });
    monaco.languages.setLanguageConfiguration(DOL_LANGUAGE_ID, dolLanguageConfig);
    monaco.languages.setMonarchTokensProvider(DOL_LANGUAGE_ID, dolTokensProvider);

    // Register VUDO theme
    monaco.editor.defineTheme('vudo', vudoTheme);
    monaco.editor.defineTheme('vudo-dark', vudoDarkTheme);
  };

  return (
    <Editor
      height="100%"
      language={DOL_LANGUAGE_ID}
      theme={theme === 'dark' ? 'vudo-dark' : 'vudo'}
      value={value || DEFAULT_CODE}
      onChange={(v) => onChange(v || '')}
      beforeMount={handleEditorWillMount}
      options={{
        fontSize: 14,
        fontFamily: "Inter, system-ui, sans-serif",
        minimap: { enabled: false },
        scrollBeyondLastLine: false,
        padding: { top: 16, bottom: 16 },
        lineNumbers: 'on',
        renderLineHighlight: 'line',
        cursorBlinking: 'smooth',
        cursorSmoothCaretAnimation: 'on',
        smoothScrolling: true,
        automaticLayout: true,
      }}
    />
  );
}
