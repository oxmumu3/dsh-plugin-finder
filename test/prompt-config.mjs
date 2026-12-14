import {readFileSync} from 'node:fs';

// The real 0.2.x constructor consumes strings. In 0.3.0+ both persona
// fields are live configuration cells. The host supplies them in production.
export function promptConfig() {
  const file=new URL('../package.json',import.meta.resolve('@deepseek-ai/dsh-system-prompt'));
  const {version}=JSON.parse(readFileSync(file,'utf8'));
  return version.startsWith('0.3.') ? {personaPrefix:{get:()=>''},personaSuffix:{get:()=>''}} : {};
}
