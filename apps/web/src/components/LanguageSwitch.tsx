import { LANGUAGE_IDS, LANGUAGES, type Language } from '../i18n/index.ts';

interface LanguageSwitchProps {
  readonly language: Language;
  readonly label: string;
  readonly onChange: (language: Language) => void;
}

export function LanguageSwitch({ language, label, onChange }: LanguageSwitchProps) {
  return (
    <select
      aria-label={label}
      value={language}
      className="min-h-11 border-b border-line bg-transparent hover:border-cream"
      onChange={(event) => onChange(event.target.value as Language)}
    >
      {LANGUAGE_IDS.map((id) => (
        <option key={id} value={id} lang={id} className="bg-dusk text-cream">
          {LANGUAGES[id].name}
        </option>
      ))}
    </select>
  );
}
