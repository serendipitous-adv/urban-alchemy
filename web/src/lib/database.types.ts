export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type JsonObject = { [key: string]: Json | undefined };

type Table<Row, Insert, Update> = {
  Row: Row;
  Insert: Insert;
  Update: Update;
  Relationships: [];
};

export type Database = {
  public: {
    Tables: {
      profiles: Table<
        {
          id: string;
          handle: string | null;
          display_name: string;
          avatar_path: string | null;
          bio: string;
          created_at: string;
          updated_at: string;
        },
        {
          id: string;
          handle?: string | null;
          display_name?: string;
          avatar_path?: string | null;
          bio?: string;
          created_at?: string;
          updated_at?: string;
        },
        {
          handle?: string | null;
          display_name?: string;
          avatar_path?: string | null;
          bio?: string;
          updated_at?: string;
        }
      >;
      user_preferences: Table<
        {
          user_id: string;
          preferences: Json;
          created_at: string;
          updated_at: string;
        },
        {
          user_id: string;
          preferences?: Json;
          created_at?: string;
          updated_at?: string;
        },
        {
          preferences?: Json;
          updated_at?: string;
        }
      >;
      module_progress: Table<
        {
          id: string;
          user_id: string;
          module_key: string;
          item_key: string;
          status: "not_started" | "in_progress" | "completed";
          progress: Json;
          completed_at: string | null;
          created_at: string;
          updated_at: string;
        },
        {
          id?: string;
          user_id: string;
          module_key: string;
          item_key: string;
          status?: "not_started" | "in_progress" | "completed";
          progress?: Json;
          completed_at?: string | null;
          created_at?: string;
          updated_at?: string;
        },
        {
          status?: "not_started" | "in_progress" | "completed";
          progress?: Json;
          completed_at?: string | null;
          updated_at?: string;
        }
      >;
      platform_notifications: Table<
        {
          id: string;
          user_id: string;
          actor_id: string | null;
          module_key: string;
          event_type: string;
          title: string;
          body: string;
          href: string | null;
          payload: Json;
          read_at: string | null;
          created_at: string;
        },
        {
          id?: string;
          user_id: string;
          actor_id?: string | null;
          module_key: string;
          event_type: string;
          title: string;
          body?: string;
          href?: string | null;
          payload?: Json;
          read_at?: string | null;
          created_at?: string;
        },
        {
          read_at?: string | null;
        }
      >;
    };
    Views: Record<string, never>;
    Functions: {
      ua_list_my_auth_sessions: {
        Args: Record<PropertyKey, never>;
        Returns: {
          session_id: string;
          created_at: string;
          last_active_at: string;
          user_agent: string | null;
          is_current: boolean;
        }[];
      };
      get_world_metrics: {
        Args: Record<PropertyKey, never>;
        Returns: {
          patch_count: number | null;
          guild_count: number | null;
          quest_count: number | null;
          player_count: number;
        }[];
      };
    };
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
};
