// src/lib/supabase/database.types.ts
// Hand-authored to match supabase/migrations/0001_init.sql.
// Regenerate with the Supabase MCP `generate_typescript_types` once the
// migration is applied (design-spec F.2 post-apply step 5).

export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export interface Database {
  public: {
    Tables: {
      portfolios: {
        Row: {
          id: string;
          owner_id: string;
          username: string | null;
          source: string;
          template: string;
          version: number;
          published_version: number | null;
          published_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          source?: string;
          template?: string;
        };
        Update: {
          source?: string;
          template?: string;
          username?: string | null;
        };
        Relationships: [];
      };
      published_pages: {
        Row: {
          username: string;
          source: string;
          template: string;
          published_at: string;
        };
        Insert: never;
        Update: never;
        Relationships: [];
      };
    };
    Views: Record<string, never>;
    Functions: {
      username_status: {
        Args: { candidate: string };
        Returns: string;
      };
      publish_portfolio: {
        Args: Record<string, never>;
        Returns: Json;
      };
      unpublish_portfolio: {
        Args: Record<string, never>;
        Returns: undefined;
      };
      delete_account: {
        Args: Record<string, never>;
        Returns: undefined;
      };
    };
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
}
