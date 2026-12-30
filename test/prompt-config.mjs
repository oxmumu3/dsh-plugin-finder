import {readFileSync} from 'node:fs';

// The real 0.2.x constructor consumes strings. In 0.3.0+ both persona
// fields are live configuration cells. The host supplies them in production.
export function promptConfig() {
  const file=new URL('../package.json',import.meta.resolve('@deepseek-ai/dsh-system-prompt'));
  const {version}=JSON.parse(readFileSync(file,'utf8'));
  if (['0.4.0-rc.1', '0.4.0-rc.2', '0.4.1-alpha.1'].includes(version)) {
    // The actual SystemPrompt reads these live cells, even on a standard session.
    const cell = value => ({ get: () => value });
    return { personaPrefix: cell(''), personaSuffix: cell(''), toolOrder: cell(undefined),
      includeHarnessIdentity: cell(true), includeRuntimeContext: cell(true) };
  }
  return version.startsWith('0.3.') ? {personaPrefix:{get:()=>''},personaSuffix:{get:()=>''}} : {};
}
