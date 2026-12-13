// The comparison tool: runs every encounter over many seeds for each gambit and level, then writes the tables the
// tuning tickets ask for. It is a development script: no page, no drawing. Each table lives in ./compare/, and this
// file is the entry the tests and GL_TABLES=1 import.
export * from './compare/common.ts';
export * from './compare/encounter.ts';
export * from './compare/dive.ts';
export * from './compare/depth.ts';
export * from './compare/arena.ts';
export * from './compare/partyThree.ts';
