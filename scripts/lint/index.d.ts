interface ParsedAst {
  readonly ast: {
    readonly body: readonly {
      readonly type: string;
      readonly source?: { readonly value?: unknown } | null;
    }[];
  };
}

declare const tseslint: {
  readonly parser: {
    parseForESLint(code: string, options?: Record<string, unknown>): ParsedAst;
  };
};

export default tseslint;
