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
      ua_quest_pages: Table<
        { id: string; creator_id: string; title: string; description: string; banner_path: string | null; status: "draft" | "published" | "archived"; module_config: Json; version: number; created_at: string; updated_at: string; published_at: string | null },
        { id?: string; creator_id: string; title: string; description: string; banner_path?: string | null; status?: "draft" | "published" | "archived"; module_config?: Json; version?: number; created_at?: string; updated_at?: string; published_at?: string | null },
        { title?: string; description?: string; banner_path?: string | null; status?: "draft" | "published" | "archived"; module_config?: Json; updated_at?: string }
      >;
      ua_quest_sidequest_suggestions: Table<
        { id: string; quest_id: string; submitted_by: string; name: string; description: string; body: string; status: "pending" | "approved" | "rejected"; reviewed_by: string | null; reviewed_at: string | null; created_at: string },
        { id?: string; quest_id: string; submitted_by: string; name: string; description: string; body?: string; status?: "pending" | "approved" | "rejected"; reviewed_by?: string | null; reviewed_at?: string | null; created_at?: string },
        Record<string, never>
      >;
      ua_minigame_submissions: Table<
        {
          id: string; quest_id: string; submitted_by: string; game_slug: string;
          game_title: string; game_description: string; manifest: Json;
          status: "submitting" | "submitted" | "changes_requested" | "creator_approved" | "declined" | "merged" | "failed" | "archived";
          github_repository: string; github_pr_number: number | null; github_pr_url: string | null;
          github_branch: string | null; head_sha: string | null; approved_head_sha: string | null; reviewed_by: string | null;
          reviewed_at: string | null; review_note: string | null; failure_reason: string | null;
          created_at: string; updated_at: string; merged_at: string | null;
        },
        Record<string, never>,
        Record<string, never>
      >;
      ua_quest_experiences: Table<
        { id: string; quest_id: string; attempt_id: string; author_id: string; story: string; photo_path: string | null; created_at: string },
        { id?: string; quest_id: string; attempt_id: string; author_id: string; story?: string; photo_path?: string | null; created_at?: string },
        Record<string, never>
      >;
      quest_vocabulary: Table<
        { id: string; user_id: string; term: string; normalized_term: string; description: string; created_at: string },
        { id?: string; user_id: string; term: string; normalized_term: string; description: string; created_at?: string },
        { term?: string; normalized_term?: string; description?: string }
      >;
      quest_primitive_proposals: Table<
        {
          id: string;
          submitted_by: string;
          vocabulary_id: string | null;
          name: string;
          normalized_name: string;
          description: string;
          example_quest: string | null;
          status: "received" | "under_review" | "accepted" | "in_development" | "available" | "declined";
          review_note: string | null;
          created_at: string;
          updated_at: string;
        },
        {
          id?: string;
          submitted_by: string;
          vocabulary_id?: string | null;
          name: string;
          normalized_name: string;
          description: string;
          example_quest?: string | null;
          status?: "received" | "under_review" | "accepted" | "in_development" | "available" | "declined";
          review_note?: string | null;
          created_at?: string;
          updated_at?: string;
        },
        {
          status?: "received" | "under_review" | "accepted" | "in_development" | "available" | "declined";
          review_note?: string | null;
          updated_at?: string;
        }
      >;
      profiles: Table<
        {
          id: string;
          handle: string | null;
          display_name: string;
          avatar_path: string | null;
          cover_path: string | null;
          bio: string;
          created_at: string;
          updated_at: string;
        },
        {
          id: string;
          handle?: string | null;
          display_name?: string;
          avatar_path?: string | null;
          cover_path?: string | null;
          bio?: string;
          created_at?: string;
          updated_at?: string;
        },
        {
          handle?: string | null;
          display_name?: string;
          avatar_path?: string | null;
          cover_path?: string | null;
          bio?: string;
          updated_at?: string;
        }
      >;
      player_posts: Table<
        { id: string; author_id: string; body: string; attachment_paths: string[]; created_at: string; updated_at: string },
        { id?: string; author_id: string; body?: string; attachment_paths?: string[]; created_at?: string; updated_at?: string },
        { body?: string; attachment_paths?: string[]; updated_at?: string }
      >;
      player_follows: Table<
        { follower_id: string; followed_id: string; created_at: string },
        { follower_id: string; followed_id: string; created_at?: string },
        Record<string, never>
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
      communication_forums: Table<
        { id: string; created_by: string; name: string; description: string; access_mode: "public" | "guild_members" | "invite_only"; status: "active" | "archived"; created_at: string; updated_at: string },
        { id?: string; created_by: string; name: string; description?: string; access_mode?: "public" | "guild_members" | "invite_only"; status?: "active" | "archived"; created_at?: string; updated_at?: string },
        { name?: string; description?: string; access_mode?: "public" | "guild_members" | "invite_only"; status?: "active" | "archived"; updated_at?: string }
      >;
      guild_forums: Table<
        { guild_id: string; forum_id: string; is_primary: boolean; created_at: string },
        { guild_id: string; forum_id: string; is_primary?: boolean; created_at?: string },
        { is_primary?: boolean }
      >;
      forum_memberships: Table<
        { forum_id: string; user_id: string; role: "member" | "moderator"; status: "active" | "left" | "removed"; created_at: string },
        { forum_id: string; user_id: string; role?: "member" | "moderator"; status?: "active" | "left" | "removed"; created_at?: string },
        { role?: "member" | "moderator"; status?: "active" | "left" | "removed" }
      >;
      forum_topics: Table<
        { id: string; forum_id: string; author_id: string; title: string; status: "open" | "locked" | "archived"; pinned_at: string | null; last_activity_at: string; created_at: string; updated_at: string; deleted_at: string | null; deleted_by: string | null },
        { id?: string; forum_id: string; author_id: string; title: string; status?: "open" | "locked" | "archived"; pinned_at?: string | null; last_activity_at?: string; created_at?: string; updated_at?: string; deleted_at?: string | null; deleted_by?: string | null },
        { title?: string; status?: "open" | "locked" | "archived"; pinned_at?: string | null; updated_at?: string; deleted_at?: string | null; deleted_by?: string | null }
      >;
      forum_posts: Table<
        { id: string; topic_id: string; author_id: string; body: string; edited_at: string | null; deleted_at: string | null; deleted_by: string | null; created_at: string; updated_at: string },
        { id?: string; topic_id: string; author_id: string; body: string; edited_at?: string | null; deleted_at?: string | null; deleted_by?: string | null; created_at?: string; updated_at?: string },
        { body?: string; edited_at?: string | null; deleted_at?: string | null; deleted_by?: string | null; updated_at?: string }
      >;
    };
    Views: Record<string, never>;
    Functions: {
      ua_my_xp_total: {
        Args: Record<PropertyKey, never>;
        Returns: number;
      };
      ua_xp_leaderboard: {
        Args: { p_limit?: number };
        Returns: {
          leaderboard_rank: number;
          player_id: string;
          display_name: string;
          handle: string | null;
          avatar_path: string | null;
          xp_total: number;
          achievements_earned: number;
        }[];
      };
      ua_is_verified_player: {
        Args: Record<PropertyKey, never>;
        Returns: boolean;
      };
      ua_player_account_is_active: {
        Args: { p_user_id: string };
        Returns: boolean;
      };
      ua_is_active_player: {
        Args: Record<PropertyKey, never>;
        Returns: boolean;
      };
      ua_get_my_account_lifecycle: {
        Args: Record<PropertyKey, never>;
        Returns: {
          status: string;
          deactivated_at: string | null;
          reactivated_at: string | null;
          can_reactivate: boolean;
        }[];
      };
      ua_deactivate_my_account: {
        Args: Record<PropertyKey, never>;
        Returns: string;
      };
      ua_reactivate_my_account: {
        Args: Record<PropertyKey, never>;
        Returns: boolean;
      };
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
          node_count: number;
          unique_visitor_count: number;
          patch_additions_24h: number | null;
          guild_additions_24h: number | null;
          quest_additions_24h: number | null;
          player_additions_24h: number;
          node_additions_24h: number;
          visitor_additions_24h: number;
        }[];
      };
      ua_touch_guest_session: {
        Args: Record<PropertyKey, never>;
        Returns: undefined;
      };
      ua_list_my_player_followers: {
        Args: Record<PropertyKey, never>;
        Returns: {
          id: string;
          handle: string | null;
          display_name: string;
          avatar_path: string | null;
          followed_at: string;
        }[];
      };
      ua_list_my_player_following: {
        Args: Record<PropertyKey, never>;
        Returns: {
          id: string;
          handle: string | null;
          display_name: string;
          avatar_path: string | null;
          followed_at: string;
        }[];
      };
      record_site_visit: {
        Args: Record<PropertyKey, never>;
        Returns: undefined;
      };
      ua_create_standalone_forum: {
        Args: { p_name: string; p_description?: string };
        Returns: string;
      };
      ua_create_forum_topic: {
        Args: { p_forum_id: string; p_title: string; p_body: string };
        Returns: string;
      };
      ua_delete_forum_topic: { Args: { p_topic_id: string }; Returns: undefined; };
      ua_edit_forum_post: { Args: { p_post_id: string; p_body: string }; Returns: undefined; };
      ua_delete_forum_post: { Args: { p_post_id: string }; Returns: undefined; };
      ua_list_player_post_reactions: {
        Args: { p_post_ids: string[] };
        Returns: { post_id: string; thumbs_up_count: number; thumbs_down_count: number; my_reaction: string | null }[];
      };
      ua_toggle_player_post_reaction: {
        Args: { p_post_id: string; p_reaction: string };
        Returns: undefined;
      };
      ua_publish_quest_v1: {
        Args: {
          p_quest_id: string;
          p_title: string;
          p_description: string;
          p_quest_type: "side_quest" | "quest";
          p_participation_config: Json;
          p_location_config: Json;
          p_definition: Json;
          p_tags?: string[];
        };
        Returns: string;
      };
      ua_toggle_quest_sidequest: { Args: { p_quest_id: string; p_sidequest_id: string; p_selected: boolean }; Returns: boolean };
      ua_complete_quest_attempt: { Args: { p_room_id: string; p_outcome: "success" | "failure" }; Returns: undefined };
      ua_review_quest_sidequest: { Args: { p_suggestion_id: string; p_decision: "approved" | "rejected" }; Returns: undefined };
      ua_update_quest_sidequest: { Args: { p_suggestion_id: string; p_name: string; p_description: string }; Returns: undefined };
      ua_list_public_guild_members: {
        Args: { p_guild_id: string };
        Returns: {
          user_id: string;
          display_name: string;
          handle: string | null;
          role: string;
          status: string;
        }[];
      };
    };
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
};
