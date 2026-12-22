// server/src/utils/queryLimits.ts
// Caps how big one GraphQL operation may be, before any resolver runs. Without it a single small
// request can nest or alias its way into thousands of field lookups.

import { GraphQLError, Kind } from 'graphql';
import type { ASTVisitor, SelectionSetNode, ValidationContext } from 'graphql';

// The app's largest query is 5 levels deep (me > trips > courses > location > lat) and ~25 fields.
export const MAX_QUERY_DEPTH = 8;
export const MAX_QUERY_FIELDS = 200;

interface Size {
  depth: number;
  fields: number;
}

/** Validation rule: rejects operations deeper or larger than the limits, counting through fragments. */
export const queryLimits =
  (maxDepth = MAX_QUERY_DEPTH, maxFields = MAX_QUERY_FIELDS) =>
  (context: ValidationContext): ASTVisitor => {
    // Each fragment is measured once, so fragments that spread each other can't make this slow.
    const fragments = new Map<string, Size>();

    const measure = (selectionSet: SelectionSetNode | undefined): Size => {
      const total: Size = { depth: 0, fields: 0 };
      for (const selection of selectionSet?.selections ?? []) {
        let size: Size;
        if (selection.kind === Kind.FIELD) {
          // Introspection has its own switch (Apollo turns it off in production).
          if (selection.name.value.startsWith('__')) continue;
          const inner = measure(selection.selectionSet);
          size = { depth: inner.depth + 1, fields: inner.fields + 1 };
        } else if (selection.kind === Kind.INLINE_FRAGMENT) {
          size = measure(selection.selectionSet);
        } else {
          size = measureFragment(selection.name.value);
        }
        total.depth = Math.max(total.depth, size.depth);
        total.fields += size.fields;
      }
      return total;
    };

    const measureFragment = (name: string): Size => {
      const known = fragments.get(name);
      if (known) return known;
      // Placeholder first: a fragment cycle ends here, and GraphQL's own rules report the cycle.
      fragments.set(name, { depth: 0, fields: 0 });
      const size = measure(context.getFragment(name)?.selectionSet);
      fragments.set(name, size);
      return size;
    };

    return {
      OperationDefinition(node) {
        const { depth, fields } = measure(node.selectionSet);
        if (depth <= maxDepth && fields <= maxFields) return;
        context.reportError(
          new GraphQLError('This query is too large.', {
            nodes: node,
            extensions: { code: 'QUERY_TOO_LARGE' },
          })
        );
      },
    };
  };
