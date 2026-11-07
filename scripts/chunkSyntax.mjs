/**
 * Finds what a built chunk holds beyond the oldest browsers we promise can run it: iOS Safari 15, and
 * Chrome, WebView and Firefox from 2021. A browser that cannot parse one chunk fails with no useful
 * message, so this reads the real output as a syntax tree. Plain JavaScript, so plain node can run it.
 */

import { parseAst } from 'vite';

const LOOKBEHIND = /\(\?<[=!]/;

/** Newer calls no target browser has and no polyfill covers, by the name of the method or global. */
const UNPROVIDED_APIS = new Set([
  'structuredClone',
  'findLast',
  'findLastIndex',
  'toSorted',
  'toReversed',
  'toSpliced',
  'groupBy',
]);

/** Node kinds a target browser cannot parse, and what to call them. */
const NODE_PROBLEMS = {
  StaticBlock: 'class static block',
  PropertyDefinition: 'class field',
  PrivateIdentifier: 'class field',
};

/** Whether a value is a syntax tree node. */
function isNode(value) {
  return typeof value === 'object' && value !== null && 'type' in value;
}

/** Calls back with a node and everything under it, saying whether it is inside a function. */
function walk(node, inFunction, visit) {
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
function regexProblems(regex) {
  const found = [];
  if (LOOKBEHIND.test(regex.pattern)) found.push('regex lookbehind');
  if (regex.flags.includes('v')) found.push('regex v flag');
  return found;
}

/** The name a call reaches, as an identifier or the last part of a member expression. */
function calledName(callee) {
  if (callee.type === 'Identifier') return callee.name;
  if (callee.type !== 'MemberExpression' || callee.computed === true) return null;
  const property = callee.property;
  return isNode(property) && property.type === 'Identifier' ? property.name : null;
}

/**
 * Everything in a chunk's code that the target browsers cannot run.
 * @param {string} code
 * @returns {string[]}
 */
export function problemsIn(code) {
  const found = new Set();
  walk(parseAst(code), false, (node, inFunction) => {
    const problem = NODE_PROBLEMS[node.type];
    if (problem !== undefined) found.add(problem);
    if (node.type === 'AwaitExpression' && !inFunction) found.add('top-level await');
    if (node.type === 'Literal' && node.regex !== undefined) {
      for (const each of regexProblems(node.regex)) found.add(each);
    }
    if (node.type === 'CallExpression' && isNode(node.callee)) {
      const name = calledName(node.callee);
      if (name !== null && UNPROVIDED_APIS.has(name)) found.add(`API ${name}`);
    }
  });
  return [...found];
}
