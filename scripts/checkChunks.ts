/**
 * Runs after every build and fails it if a built chunk holds syntax or calls beyond what the oldest
 * browsers we promise can run: iOS Safari 15, and Chrome, WebView and Firefox from 2021. A browser that
 * cannot parse one chunk fails with no useful message, so this reads the real output as a syntax tree.
 */

import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseAst } from 'vite';

const ASSET_DIR = 'dist/assets';
const FAILURE_EXIT_CODE = 1;
const LOOKBEHIND = /\(\?<[=!]/;

/** A syntax tree node, with only the fields read here. */
interface TreeNode {
  type: string;
  [field: string]: unknown;
}

/** Newer calls no target browser has and no polyfill covers, by the name of the method or global. */
const UNPROVIDED_APIS: ReadonlySet<string> = new Set([
  'structuredClone',
  'findLast',
  'findLastIndex',
  'toSorted',
  'toReversed',
  'toSpliced',
  'groupBy',
]);

/** Node kinds a target browser cannot parse, and what to call them. */
const NODE_PROBLEMS: Readonly<Record<string, string>> = {
  StaticBlock: 'class static block',
  PropertyDefinition: 'class field',
  PrivateIdentifier: 'class field',
};

/** Whether a value is a syntax tree node. */
function isNode(value: unknown): value is TreeNode {
  return typeof value === 'object' && value !== null && 'type' in value;
}

/** Calls back with a node and everything under it; functions tell children they are inside one. */
function walk(
  node: TreeNode,
  inFunction: boolean,
  visit: (n: TreeNode, inFn: boolean) => void,
): void {
  visit(node, inFunction);
  const nested = inFunction || /Function/.test(node.type);
  for (const value of Object.values(node)) {
    if (Array.isArray(value)) {
      for (const item of value) if (isNode(item)) walk(item, nested, visit);
    } else if (isNode(value)) {
      walk(value, nested, visit);
    }
  }
}

/** The problems of a regular expression literal. */
function regexProblems(regex: { pattern: string; flags: string }): string[] {
  const found: string[] = [];
  if (LOOKBEHIND.test(regex.pattern)) found.push('regex lookbehind');
  if (regex.flags.includes('v')) found.push('regex v flag');
  return found;
}

/** The name a call reaches, as an identifier or the last part of a member expression. */
function calledName(callee: TreeNode): string | null {
  if (callee.type === 'Identifier') return callee.name as string;
  if (callee.type !== 'MemberExpression' || callee.computed === true) return null;
  const property = callee.property;
  return isNode(property) && property.type === 'Identifier' ? (property.name as string) : null;
}

/** Everything in a chunk's code that the target browsers cannot run. */
export function problemsIn(code: string): string[] {
  const found = new Set<string>();
  const tree = parseAst(code) as unknown as TreeNode;
  walk(tree, false, (node, inFunction) => {
    const problem = NODE_PROBLEMS[node.type];
    if (problem !== undefined) found.add(problem);
    if (node.type === 'AwaitExpression' && !inFunction) found.add('top-level await');
    if (node.type === 'Literal' && node.regex !== undefined) {
      for (const each of regexProblems(node.regex as { pattern: string; flags: string })) {
        found.add(each);
      }
    }
    if (node.type === 'CallExpression' && isNode(node.callee)) {
      const name = calledName(node.callee);
      if (name !== null && UNPROVIDED_APIS.has(name)) found.add(`API ${name}`);
    }
  });
  return [...found];
}

/** Checks every built chunk and sets a failing exit code if any has a problem. */
function checkBuild(): void {
  const chunks = readdirSync(ASSET_DIR).filter((name) => name.endsWith('.js'));
  let failed = chunks.length === 0;
  for (const name of chunks) {
    const problems = problemsIn(readFileSync(join(ASSET_DIR, name), 'utf8'));
    if (problems.length > 0) {
      failed = true;
      process.stderr.write(`${name}: ${problems.join(', ')}\n`);
    }
  }
  process.stdout.write(`checked ${chunks.length} built chunks: ${failed ? 'FAILED' : 'ok'}\n`);
  if (failed) process.exitCode = FAILURE_EXIT_CODE;
}

if (import.meta.main === true) checkBuild();
