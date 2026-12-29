/** WebFrame: on a desktop browser the app is one phone-width column, and toasts and sheets live inside it. */
import fs from 'fs';
import path from 'path';

const read = (file: string) => fs.readFileSync(path.join(__dirname, file), 'utf8');

it('is one 440px column on web and nothing on native', () => {
  const src = read('WebFrame.tsx');
  expect(src).toMatch(/Platform\.OS !== 'web'\) return <>\{children\}<\/>/);
  expect(src.match(/maxWidth: 440/g)?.length).toBe(1);
});

it('is exported from the ui entry', () => {
  expect(read('index.ts')).toMatch(/export \{ WebFrame \} from '\.\/WebFrame'/);
});
