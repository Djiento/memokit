export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "17.1"
  }
  public: {
    Tables: {
      admin_roles: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          role: Database["public"]["Enums"]["admin_role_type"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          role: Database["public"]["Enums"]["admin_role_type"]
          user_id: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          role?: Database["public"]["Enums"]["admin_role_type"]
          user_id?: string
        }
        Relationships: []
      }
      categories: {
        Row: {
          color: string | null
          created_at: string
          deleted_at: string | null
          description: string | null
          icon_key: string | null
          id: string
          is_active: boolean
          is_system: boolean
          name: string
          owner_id: string | null
          position: number
          slug: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          color?: string | null
          created_at?: string
          deleted_at?: string | null
          description?: string | null
          icon_key?: string | null
          id?: string
          is_active?: boolean
          is_system?: boolean
          name: string
          owner_id?: string | null
          position?: number
          slug: string
          updated_at?: string
        }
        Update: {
          color?: string | null
          created_at?: string
          deleted_at?: string | null
          description?: string | null
          icon_key?: string | null
          id?: string
          is_active?: boolean
          is_system?: boolean
          name?: string
          owner_id?: string | null
          position?: number
          slug?: string
          updated_at?: string
        }
        Relationships: []
      }
      collections: {
        Row: {
          created_at: string
          deleted_at: string | null
          description: string | null
          icon_key: string | null
          id: string
          name: string
          owner_id: string
          position: number
          slug: string
          technology_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          deleted_at?: string | null
          description?: string | null
          icon_key?: string | null
          id?: string
          name: string
          owner_id: string
          position?: number
          slug: string
          technology_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          deleted_at?: string | null
          description?: string | null
          icon_key?: string | null
          id?: string
          name?: string
          owner_id?: string
          position?: number
          slug?: string
          technology_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "collections_technology_id_fkey"
            columns: ["technology_id"]
            isOneToOne: false
            referencedRelation: "technologies"
            referencedColumns: ["id"]
          },
        ]
      }
      developer_resource_categories: {
        Row: {
          color: string | null
          created_at: string
          description: string | null
          icon_key: string | null
          id: string
          is_system: boolean
          name: string
          owner_id: string | null
          position: number
          slug: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          color?: string | null
          created_at?: string
          description?: string | null
          icon_key?: string | null
          id?: string
          is_system?: boolean
          name: string
          owner_id?: string | null
          position?: number
          slug: string
          updated_at?: string
        }
        Update: {
          color?: string | null
          created_at?: string
          description?: string | null
          icon_key?: string | null
          id?: string
          is_system?: boolean
          name?: string
          owner_id?: string | null
          position?: number
          slug?: string
          updated_at?: string
        }
        Relationships: []
      }
      developer_resource_category_links: {
        Row: {
          category_id: string
          created_at: string
          resource_id: string
        }
        ComputedFields: never
        Insert: {
          category_id: string
          created_at?: string
          resource_id: string
        }
        Update: {
          category_id?: string
          created_at?: string
          resource_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "developer_resource_category_links_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "developer_resource_categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "developer_resource_category_links_resource_id_fkey"
            columns: ["resource_id"]
            isOneToOne: false
            referencedRelation: "developer_resources"
            referencedColumns: ["id"]
          },
        ]
      }
      developer_resources: {
        Row: {
          created_at: string
          deleted_at: string | null
          description: string | null
          documentation_url: string | null
          external_identifier: string | null
          icon_key: string | null
          icon_storage_path: string | null
          icon_url: string | null
          id: string
          is_active: boolean
          is_system: boolean
          last_checked_at: string | null
          latest_release_at: string | null
          latest_version: string | null
          marketplace_url: string | null
          metadata: NonNullable<Json>
          name: string
          owner_id: string | null
          package_name: string | null
          publisher: string | null
          repository_url: string | null
          resource_type: Database["public"]["Enums"]["developer_resource_type"]
          slug: string
          updated_at: string
          website_url: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          deleted_at?: string | null
          description?: string | null
          documentation_url?: string | null
          external_identifier?: string | null
          icon_key?: string | null
          icon_storage_path?: string | null
          icon_url?: string | null
          id?: string
          is_active?: boolean
          is_system?: boolean
          last_checked_at?: string | null
          latest_release_at?: string | null
          latest_version?: string | null
          marketplace_url?: string | null
          metadata?: NonNullable<Json>
          name: string
          owner_id?: string | null
          package_name?: string | null
          publisher?: string | null
          repository_url?: string | null
          resource_type: Database["public"]["Enums"]["developer_resource_type"]
          slug: string
          updated_at?: string
          website_url?: string | null
        }
        Update: {
          created_at?: string
          deleted_at?: string | null
          description?: string | null
          documentation_url?: string | null
          external_identifier?: string | null
          icon_key?: string | null
          icon_storage_path?: string | null
          icon_url?: string | null
          id?: string
          is_active?: boolean
          is_system?: boolean
          last_checked_at?: string | null
          latest_release_at?: string | null
          latest_version?: string | null
          marketplace_url?: string | null
          metadata?: NonNullable<Json>
          name?: string
          owner_id?: string | null
          package_name?: string | null
          publisher?: string | null
          repository_url?: string | null
          resource_type?: Database["public"]["Enums"]["developer_resource_type"]
          slug?: string
          updated_at?: string
          website_url?: string | null
        }
        Relationships: []
      }
      favorites: {
        Row: {
          created_at: string
          id: string
          memo_id: string
          owner_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          memo_id: string
          owner_id: string
        }
        Update: {
          created_at?: string
          id?: string
          memo_id?: string
          owner_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "favorites_memo_owner_fkey"
            columns: ["memo_id", "owner_id"]
            isOneToOne: false
            referencedRelation: "memos"
            referencedColumns: ["id", "owner_id"]
          },
        ]
      }
      memo_attachments: {
        Row: {
          bucket_id: string
          created_at: string
          id: string
          memo_id: string
          mime_type: string
          original_filename: string
          owner_id: string
          size_bytes: number
          storage_path: string
        }
        ComputedFields: never
        Insert: {
          bucket_id?: string
          created_at?: string
          id?: string
          memo_id: string
          mime_type: string
          original_filename: string
          owner_id: string
          size_bytes: number
          storage_path: string
        }
        Update: {
          bucket_id?: string
          created_at?: string
          id?: string
          memo_id?: string
          mime_type?: string
          original_filename?: string
          owner_id?: string
          size_bytes?: number
          storage_path?: string
        }
        Relationships: [
          {
            foreignKeyName: "memo_attachments_memo_owner_fkey"
            columns: ["memo_id", "owner_id"]
            isOneToOne: false
            referencedRelation: "memos"
            referencedColumns: ["id", "owner_id"]
          },
        ]
      }
      memo_revisions: {
        Row: {
          code_language: string | null
          content: string
          created_at: string
          created_by: string | null
          description: string | null
          id: string
          memo_id: string
          memo_type: Database["public"]["Enums"]["memo_type"]
          owner_id: string
          revision_number: number
          title: string
        }
        ComputedFields: never
        Insert: {
          code_language?: string | null
          content: string
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          memo_id: string
          memo_type: Database["public"]["Enums"]["memo_type"]
          owner_id: string
          revision_number: number
          title: string
        }
        Update: {
          code_language?: string | null
          content?: string
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          memo_id?: string
          memo_type?: Database["public"]["Enums"]["memo_type"]
          owner_id?: string
          revision_number?: number
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "memo_revisions_memo_owner_fkey"
            columns: ["memo_id", "owner_id"]
            isOneToOne: false
            referencedRelation: "memos"
            referencedColumns: ["id", "owner_id"]
          },
        ]
      }
      memo_tags: {
        Row: {
          created_at: string
          memo_id: string
          owner_id: string
          tag_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          memo_id: string
          owner_id: string
          tag_id: string
        }
        Update: {
          created_at?: string
          memo_id?: string
          owner_id?: string
          tag_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "memo_tags_memo_owner_fkey"
            columns: ["memo_id", "owner_id"]
            isOneToOne: false
            referencedRelation: "memos"
            referencedColumns: ["id", "owner_id"]
          },
          {
            foreignKeyName: "memo_tags_tag_owner_fkey"
            columns: ["tag_id", "owner_id"]
            isOneToOne: false
            referencedRelation: "tags"
            referencedColumns: ["id", "owner_id"]
          },
        ]
      }
      memos: {
        Row: {
          archived_at: string | null
          client_id: string | null
          code_language: string | null
          collection_id: string | null
          content: string
          created_at: string
          deleted_at: string | null
          description: string | null
          id: string
          memo_type: Database["public"]["Enums"]["memo_type"]
          owner_id: string
          published_at: string | null
          revision: number
          search_vector: unknown
          technology_id: string
          title: string
          updated_at: string
          visibility: Database["public"]["Enums"]["memo_visibility"]
        }
        ComputedFields: never
        Insert: {
          archived_at?: string | null
          client_id?: string | null
          code_language?: string | null
          collection_id?: string | null
          content?: string
          created_at?: string
          deleted_at?: string | null
          description?: string | null
          id?: string
          memo_type: Database["public"]["Enums"]["memo_type"]
          owner_id: string
          published_at?: string | null
          revision?: number
          search_vector?: never
          technology_id: string
          title: string
          updated_at?: string
          visibility?: Database["public"]["Enums"]["memo_visibility"]
        }
        Update: {
          archived_at?: string | null
          client_id?: string | null
          code_language?: string | null
          collection_id?: string | null
          content?: string
          created_at?: string
          deleted_at?: string | null
          description?: string | null
          id?: string
          memo_type?: Database["public"]["Enums"]["memo_type"]
          owner_id?: string
          published_at?: string | null
          revision?: number
          search_vector?: never
          technology_id?: string
          title?: string
          updated_at?: string
          visibility?: Database["public"]["Enums"]["memo_visibility"]
        }
        Relationships: [
          {
            foreignKeyName: "memos_collection_owner_technology_fkey"
            columns: ["collection_id", "owner_id", "technology_id"]
            isOneToOne: false
            referencedRelation: "collections"
            referencedColumns: ["id", "owner_id", "technology_id"]
          },
          {
            foreignKeyName: "memos_technology_id_fkey"
            columns: ["technology_id"]
            isOneToOne: false
            referencedRelation: "technologies"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          avatar_url: string | null
          avatar_path: string | null
          bio: string | null
          created_at: string
          display_name: string
          id: string
          public_join_date: boolean
          public_profile_enabled: boolean
          public_technologies: boolean
          updated_at: string
          username: string | null
        }
        ComputedFields: never
        Insert: {
          avatar_url?: string | null
          avatar_path?: string | null
          bio?: string | null
          created_at?: string
          display_name?: string
          id: string
          public_join_date?: boolean
          public_profile_enabled?: boolean
          public_technologies?: boolean
          updated_at?: string
          username?: string | null
        }
        Update: {
          avatar_url?: string | null
          avatar_path?: string | null
          bio?: string | null
          created_at?: string
          display_name?: string
          id?: string
          public_join_date?: boolean
          public_profile_enabled?: boolean
          public_technologies?: boolean
          updated_at?: string
          username?: string | null
        }
        Relationships: []
      }
      community_saved_memos: {
        Row: { id: string; user_id: string; memo_id: string; created_at: string }
        Insert: { id?: string; user_id: string; memo_id: string; created_at?: string }
        Update: { id?: string; user_id?: string; memo_id?: string; created_at?: string }
        Relationships: []
      }
      community_reports: {
        Row: {
          id: string
          reporter_id: string
          memo_id: string | null
          comment_id: string | null
          report_type: Database["public"]["Enums"]["community_report_type"]
          description: string | null
          status: Database["public"]["Enums"]["community_report_status"]
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          reporter_id: string
          memo_id?: string | null
          comment_id?: string | null
          report_type: Database["public"]["Enums"]["community_report_type"]
          description?: string | null
          status?: Database["public"]["Enums"]["community_report_status"]
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          reporter_id?: string
          memo_id?: string | null
          comment_id?: string | null
          report_type?: Database["public"]["Enums"]["community_report_type"]
          description?: string | null
          status?: Database["public"]["Enums"]["community_report_status"]
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      memo_comments: {
        Row: { id: string; memo_id: string; author_id: string; body: string; created_at: string; updated_at: string; deleted_at: string | null }
        Insert: { id?: string; memo_id: string; author_id: string; body: string; created_at?: string; updated_at?: string; deleted_at?: string | null }
        Update: { id?: string; memo_id?: string; author_id?: string; body?: string; created_at?: string; updated_at?: string; deleted_at?: string | null }
        Relationships: []
      }
      memo_likes: {
        Row: { memo_id: string; user_id: string; created_at: string }
        Insert: { memo_id: string; user_id: string; created_at?: string }
        Update: { memo_id?: string; user_id?: string; created_at?: string }
        Relationships: []
      }
      memo_share_links: {
        Row: { id: string; memo_id: string; owner_id: string; token_hash: string; created_at: string; revoked_at: string | null; last_used_at: string | null }
        Insert: { id?: string; memo_id: string; owner_id: string; token_hash: string; created_at?: string; revoked_at?: string | null; last_used_at?: string | null }
        Update: { id?: string; memo_id?: string; owner_id?: string; token_hash?: string; created_at?: string; revoked_at?: string | null; last_used_at?: string | null }
        Relationships: []
      }
      resource_updates: {
        Row: {
          created_at: string
          description: string | null
          discovered_at: string
          external_id: string | null
          id: string
          release_url: string | null
          released_at: string | null
          resource_id: string
          source: string
          title: string
          version: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string | null
          discovered_at?: string
          external_id?: string | null
          id?: string
          release_url?: string | null
          released_at?: string | null
          resource_id: string
          source: string
          title: string
          version?: string | null
        }
        Update: {
          created_at?: string
          description?: string | null
          discovered_at?: string
          external_id?: string | null
          id?: string
          release_url?: string | null
          released_at?: string | null
          resource_id?: string
          source?: string
          title?: string
          version?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "resource_updates_resource_id_fkey"
            columns: ["resource_id"]
            isOneToOne: false
            referencedRelation: "developer_resources"
            referencedColumns: ["id"]
          },
        ]
      }
      tags: {
        Row: {
          color: string | null
          created_at: string
          id: string
          name: string
          owner_id: string
          slug: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          color?: string | null
          created_at?: string
          id?: string
          name: string
          owner_id: string
          slug: string
          updated_at?: string
        }
        Update: {
          color?: string | null
          created_at?: string
          id?: string
          name?: string
          owner_id?: string
          slug?: string
          updated_at?: string
        }
        Relationships: []
      }
      technologies: {
        Row: {
          category_id: string
          color: string | null
          created_at: string
          deleted_at: string | null
          description: string | null
          documentation_url: string | null
          icon_key: string | null
          id: string
          is_active: boolean
          is_system: boolean
          name: string
          owner_id: string | null
          position: number
          slug: string
          updated_at: string
          website_url: string | null
        }
        ComputedFields: never
        Insert: {
          category_id: string
          color?: string | null
          created_at?: string
          deleted_at?: string | null
          description?: string | null
          documentation_url?: string | null
          icon_key?: string | null
          id?: string
          is_active?: boolean
          is_system?: boolean
          name: string
          owner_id?: string | null
          position?: number
          slug: string
          updated_at?: string
          website_url?: string | null
        }
        Update: {
          category_id?: string
          color?: string | null
          created_at?: string
          deleted_at?: string | null
          description?: string | null
          documentation_url?: string | null
          icon_key?: string | null
          id?: string
          is_active?: boolean
          is_system?: boolean
          name?: string
          owner_id?: string | null
          position?: number
          slug?: string
          updated_at?: string
          website_url?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "technologies_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "categories"
            referencedColumns: ["id"]
          },
        ]
      }
      user_preferences: {
        Row: {
          created_at: string
          id: string
          language: string
          preferences: NonNullable<Json>
          theme: Database["public"]["Enums"]["theme_preference"]
          timezone: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          language?: string
          preferences?: NonNullable<Json>
          theme?: Database["public"]["Enums"]["theme_preference"]
          timezone?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          language?: string
          preferences?: NonNullable<Json>
          theme?: Database["public"]["Enums"]["theme_preference"]
          timezone?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      user_resource_library: {
        Row: {
          added_at: string
          created_at: string
          deleted_at: string | null
          id: string
          is_favorite: boolean
          last_seen_update_at: string | null
          last_tested_at: string | null
          personal_notes: string | null
          personal_rating: number | null
          resource_id: string
          resource_owner_id: string | null
          status: Database["public"]["Enums"]["user_resource_status"]
          track_updates: boolean
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          added_at?: string
          created_at?: string
          deleted_at?: string | null
          id?: string
          is_favorite?: boolean
          last_seen_update_at?: string | null
          last_tested_at?: string | null
          personal_notes?: string | null
          personal_rating?: number | null
          resource_id: string
          resource_owner_id?: string | null
          status?: Database["public"]["Enums"]["user_resource_status"]
          track_updates?: boolean
          updated_at?: string
          user_id: string
        }
        Update: {
          added_at?: string
          created_at?: string
          deleted_at?: string | null
          id?: string
          is_favorite?: boolean
          last_seen_update_at?: string | null
          last_tested_at?: string | null
          personal_notes?: string | null
          personal_rating?: number | null
          resource_id?: string
          resource_owner_id?: string | null
          status?: Database["public"]["Enums"]["user_resource_status"]
          track_updates?: boolean
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_resource_library_resource_id_fkey"
            columns: ["resource_id"]
            isOneToOne: false
            referencedRelation: "developer_resources"
            referencedColumns: ["id"]
          },
        ]
      }
      user_seen_resource_updates: {
        Row: {
          seen_at: string
          update_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          seen_at?: string
          update_id: string
          user_id: string
        }
        Update: {
          seen_at?: string
          update_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_seen_resource_updates_update_id_fkey"
            columns: ["update_id"]
            isOneToOne: false
            referencedRelation: "resource_updates"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_seen_resource_updates_update_id_fkey"
            columns: ["update_id"]
            isOneToOne: false
            referencedRelation: "user_unread_resource_updates"
            referencedColumns: ["update_id"]
          },
        ]
      }
      user_technologies: {
        Row: {
          added_at: string
          owner_id: string
          technology_id: string
        }
        ComputedFields: never
        Insert: {
          added_at?: string
          owner_id: string
          technology_id: string
        }
        Update: {
          added_at?: string
          owner_id?: string
          technology_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_technologies_technology_id_fkey"
            columns: ["technology_id"]
            isOneToOne: false
            referencedRelation: "technologies"
            referencedColumns: ["id"]
          },
        ]
      }
      user_recent_memos: {
        Row: {
          created_at: string
          id: string
          last_viewed_at: string
          memo_id: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          last_viewed_at?: string
          memo_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          last_viewed_at?: string
          memo_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_recent_memos_memo_owner_fkey"
            columns: ["memo_id", "user_id"]
            isOneToOne: false
            referencedRelation: "memos"
            referencedColumns: ["id", "owner_id"]
          },
        ]
      }
    }
    Views: {
      user_unread_resource_updates: {
        Row: {
          description: string | null
          discovered_at: string | null
          release_url: string | null
          released_at: string | null
          resource_id: string | null
          source: string | null
          title: string | null
          update_id: string | null
          user_id: string | null
          version: string | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "user_resource_library_resource_id_fkey"
            columns: ["resource_id"]
            isOneToOne: false
            referencedRelation: "developer_resources"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Functions: {
      community_add_comment: {
        Args: { p_memo_id: string; p_body: string }
        Returns: string
      }
      community_add_report: {
        Args: {
          p_comment_id: string | null
          p_description: string | null
          p_memo_id: string | null
          p_report_type: Database["public"]["Enums"]["community_report_type"]
        }
        Returns: string
      }
      community_create_unlisted_share: {
        Args: { p_memo_id: string }
        Returns: string
      }
      community_delete_comment: {
        Args: { p_comment_id: string }
        Returns: boolean
      }
      community_get_comments: {
        Args: { p_limit?: number; p_memo_id: string; p_offset?: number }
        Returns: {
          author_name: string
          author_username: string | null
          body: string
          comment_id: string
          created_at: string
          is_mine: boolean
          updated_at: string
        }[]
      }
      community_get_profile: {
        Args: { p_username: string }
        Returns: Json
      }
      community_get_public_memo: {
        Args: { p_memo_id: string }
        Returns: Json
      }
      community_get_unlisted_memo: {
        Args: { p_memo_id: string; p_token: string }
        Returns: Json
      }
      community_revoke_unlisted_share: {
        Args: { p_memo_id: string }
        Returns: boolean
      }
      community_search_memos: {
        Args: {
          p_author?: string | null
          p_category_id?: string | null
          p_page?: number
          p_page_size?: number
          p_query?: string | null
          p_sort?: string
          p_tag?: string | null
          p_technology_id?: string | null
          p_type?: Database["public"]["Enums"]["memo_type"] | null
        }
        Returns: {
          author_name: string
          author_username: string | null
          category_name: string | null
          code_language: string | null
          comment_count: number
          description: string | null
          like_count: number
          memo_id: string
          memo_type: Database["public"]["Enums"]["memo_type"]
          published_at: string | null
          tags: Json
          technology_name: string | null
          title: string
          total_count: number
          updated_at: string
        }[]
      }
      community_toggle_like: {
        Args: { p_memo_id: string }
        Returns: Json
      }
      community_toggle_saved: {
        Args: { p_memo_id: string }
        Returns: Json
      }
      community_update_comment: {
        Args: { p_body: string; p_comment_id: string }
        Returns: boolean
      }
      is_admin: { Args: Record<PropertyKey, never>; Returns: boolean }
      restore_user_backup: {
        Args: {
          p_allow_public_memos: boolean
          p_backup: Json
          p_default_technology_id: string | null
          p_restore_preferences: boolean
        }
        Returns: Json
      }
      create_personal_developer_resource: {
        Args: {
          p_category_id: string | null
          p_description: string | null
          p_documentation_url: string | null
          p_external_identifier: string | null
          p_latest_version: string | null
          p_marketplace_url: string | null
          p_name: string
          p_package_name: string | null
          p_publisher: string | null
          p_resource_type: Database["public"]["Enums"]["developer_resource_type"]
          p_repository_url: string | null
          p_slug: string
          p_website_url: string | null
        }
        Returns: string
      }
      create_personal_developer_resource_with_icon: {
        Args: {
          p_category_id: string | null
          p_description: string | null
          p_documentation_url: string | null
          p_external_identifier: string | null
          p_icon_key: string | null
          p_latest_version: string | null
          p_marketplace_url: string | null
          p_name: string
          p_package_name: string | null
          p_publisher: string | null
          p_resource_type: Database["public"]["Enums"]["developer_resource_type"]
          p_repository_url: string | null
          p_slug: string
          p_website_url: string | null
        }
        Returns: string
      }
      soft_delete_personal_developer_resource: {
        Args: { p_resource_id: string }
        Returns: boolean
      }
      update_personal_developer_resource: {
        Args: {
          p_category_id: string | null
          p_description: string | null
          p_documentation_url: string | null
          p_external_identifier: string | null
          p_latest_version: string | null
          p_marketplace_url: string | null
          p_name: string
          p_package_name: string | null
          p_publisher: string | null
          p_resource_id: string
          p_resource_type: Database["public"]["Enums"]["developer_resource_type"]
          p_repository_url: string | null
          p_slug: string
          p_website_url: string | null
        }
        Returns: boolean
      }
      update_personal_developer_resource_with_icon: {
        Args: {
          p_category_id: string | null
          p_description: string | null
          p_documentation_url: string | null
          p_external_identifier: string | null
          p_icon_key: string | null
          p_latest_version: string | null
          p_marketplace_url: string | null
          p_name: string
          p_package_name: string | null
          p_publisher: string | null
          p_resource_id: string
          p_resource_type: Database["public"]["Enums"]["developer_resource_type"]
          p_repository_url: string | null
          p_slug: string
          p_website_url: string | null
        }
        Returns: boolean
      }
      search_developer_resources: {
        Args: {
          p_category_id?: string | null
          p_favorites_only?: boolean
          p_personal_only?: boolean | null
          p_publisher?: string | null
          p_query?: string | null
          p_scope?: string
          p_sort?: string
          p_status?: Database["public"]["Enums"]["user_resource_status"] | null
          p_track_updates?: boolean | null
          p_types?: Database["public"]["Enums"]["developer_resource_type"][] | null
        }
        Returns: {
          added_at: string | null
          category_ids: string[]
          category_names: string[]
          created_at: string
          description: string | null
          documentation_url: string | null
          external_identifier: string | null
          icon_key: string | null
          icon_url: string | null
          id: string
          is_favorite: boolean
          is_system: boolean
          last_tested_at: string | null
          latest_release_at: string | null
          latest_version: string | null
          library_entry_id: string | null
          marketplace_url: string | null
          name: string
          owner_id: string | null
          package_name: string | null
          personal_notes: string | null
          personal_rating: number | null
          publisher: string | null
          repository_url: string | null
          resource_type: Database["public"]["Enums"]["developer_resource_type"]
          slug: string
          track_updates: boolean
          updated_at: string
          user_status: Database["public"]["Enums"]["user_resource_status"] | null
          website_url: string | null
        }[]
      }
      list_user_tags: {
        Args: { p_query: string | null }
        Returns: {
          color: string | null
          created_at: string
          memo_count: number
          name: string
          slug: string
          tag_id: string
        }[]
      }
      record_memo_view: { Args: { p_memo_id: string }; Returns: undefined }
      search_recent_memos: {
        Args: {
          p_category_id: string | null
          p_query: string | null
          p_technology_id: string | null
          p_type: Database["public"]["Enums"]["memo_type"] | null
        }
        Returns: {
          last_viewed_at: string
          memo_id: string
        }[]
      }
      search_user_memos: {
        Args: {
          p_category_id: string | null
          p_collection_id: string | null
          p_created_from: string | null
          p_created_to: string | null
          p_direction: string
          p_favorites_only: boolean
          p_query: string | null
          p_sort: string
          p_tag_ids: string[]
          p_technology_id: string | null
          p_type: Database["public"]["Enums"]["memo_type"] | null
          p_updated_from: string | null
          p_updated_to: string | null
          p_visibility: Database["public"]["Enums"]["memo_visibility"] | null
        }
        Returns: Database["public"]["Tables"]["memos"]["Row"][]
      }
      soft_delete_memo_collection: {
        Args: { p_collection_id: string }
        Returns: boolean
      }
      sync_ack: {
        Args: { p_cursor: number; p_device_id: string }
        Returns: Json
      }
      sync_list_conflicts: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      sync_list_devices: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      sync_pull: {
        Args: { p_device_id: string; p_limit?: number }
        Returns: Json
      }
      sync_push: {
        Args: { p_device_id: string; p_operations: Json }
        Returns: Json
      }
      sync_register_device: {
        Args: { p_device_id: string; p_name: string }
        Returns: Json
      }
      sync_resolve_conflict: {
        Args: {
          p_choice: string
          p_conflict_id: string
          p_device_id: string
          p_local_payload: Json
          p_operation_id: string
        }
        Returns: Json
      }
      sync_revoke_device: {
        Args: { p_device_id: string }
        Returns: Json
      }
    }
    Enums: {
      admin_role_type: "SUPER_ADMIN" | "ADMIN" | "MODERATOR"
      community_report_status: "OUVERT" | "EN_COURS" | "TRAITE" | "REJETE"
      community_report_type: "SPAM" | "CONTENU_INAPPROPRIE" | "CONTENU_TROMPEUR" | "VIOLATION_DROITS" | "AUTRE"
      developer_resource_type:
        | "LIBRARY"
        | "FRAMEWORK"
        | "PLUGIN"
        | "EXTENSION"
        | "TOOL"
        | "SERVICE"
        | "API"
        | "AI_TOOL"
        | "OTHER"
      memo_type:
        | "COMMAND"
        | "CODE"
        | "CONFIGURATION"
        | "PROCEDURE"
        | "NOTE"
        | "SQL"
        | "SHORTCUT"
      memo_visibility: "PRIVATE" | "UNLISTED" | "PUBLIC"
      theme_preference: "SYSTEM" | "LIGHT" | "DARK"
      user_resource_status:
        | "WANT_TO_TRY"
        | "TESTING"
        | "TESTED"
        | "USING"
        | "ARCHIVED"
        | "DISMISSED"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      admin_role_type: ["SUPER_ADMIN", "ADMIN", "MODERATOR"],
      developer_resource_type: [
        "LIBRARY",
        "FRAMEWORK",
        "PLUGIN",
        "EXTENSION",
        "TOOL",
        "SERVICE",
        "API",
        "AI_TOOL",
        "OTHER",
      ],
      memo_type: [
        "COMMAND",
        "CODE",
        "CONFIGURATION",
        "PROCEDURE",
        "NOTE",
        "SQL",
        "SHORTCUT",
      ],
      memo_visibility: ["PRIVATE", "UNLISTED", "PUBLIC"],
      theme_preference: ["SYSTEM", "LIGHT", "DARK"],
      user_resource_status: [
        "WANT_TO_TRY",
        "TESTING",
        "TESTED",
        "USING",
        "ARCHIVED",
        "DISMISSED",
      ],
    },
  },
} as const