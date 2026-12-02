// Vite serves a file as its text with the ?raw suffix; the tests read the README that way.
declare module "*.md?raw" {
  const text: string;
  export default text;
}
