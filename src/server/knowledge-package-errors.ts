import type {PackageProblemCode} from '../shared/knowledge-package-contracts.ts';
export class PackageReaderError extends Error {readonly code:PackageProblemCode;constructor(code:PackageProblemCode){super(code);this.code=code;}}
