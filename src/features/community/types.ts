import type { MemoType, MemoVisibility } from "@/features/memos/types";

export type CommunityMemo = {
  memo_id: string;
  title: string;
  description: string | null;
  memo_type: MemoType;
  code_language: string | null;
  published_at: string | null;
  updated_at: string;
  author_name: string;
  author_username: string | null;
  technology_name: string | null;
  category_name: string | null;
  tags: Array<{ name: string; slug: string; color: string | null }>;
  like_count: number;
  comment_count: number;
  total_count: number;
};

export type PublicMemoDetail = {
  id: string;
  title: string;
  description: string | null;
  memo_type: MemoType;
  content: string;
  code_language: string | null;
  published_at?: string | null;
  updated_at: string;
  author_name?: string;
  author_username?: string | null;
  author_avatar_url?: string | null;
  technology: { id: string; name: string } | null;
  category: { id: string; name: string } | null;
  tags: Array<{ name: string; slug: string; color: string | null }>;
  like_count?: number;
  comment_count?: number;
  unlisted?: boolean;
};

export type CommunityComment = {
  comment_id: string;
  body: string;
  created_at: string;
  updated_at: string;
  author_name: string;
  author_username: string | null;
  is_mine: boolean;
};

export type CommunityProfile = {
  display_name: string;
  username: string | null;
  bio: string | null;
  avatar_url: string | null;
  created_at: string | null;
  publications: Array<{
    id: string;
    title: string;
    description: string | null;
    memo_type: MemoType;
    published_at: string;
    updated_at: string;
  }>;
};

export type MemoPublication = {
  id: string;
  title: string;
  technology_id: string;
  visibility: MemoVisibility;
  published_at: string | null;
  updated_at: string;
};
