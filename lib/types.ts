export type Passage = {
  id: string;
  documentId: string;
  documentName: string;
  page: number | null;
  text: string;
  score?: number;
};

export type DocumentPayload = {
  id: string;
  name: string;
  mimeType: string;
  size: number;
  pageCount: number | null;
  uploadedAt: string;
  version: number;
  passages: Passage[];
};

export type DocumentSummary = Pick<
  DocumentPayload,
  "id" | "name" | "mimeType" | "size" | "pageCount" | "uploadedAt" | "version"
> & { passageCount: number };

export type LocalSession = {
  accountId: string;
  email: string;
  key: CryptoKey;
};

export type ChatCitation = {
  passageId: string;
  documentId: string;
  documentName: string;
  page: number | null;
  quote: string;
};

export type ChatMessage = {
  id: string;
  role: "user" | "assistant";
  content: string;
  citations?: ChatCitation[];
  mode?: "local" | "ai";
  createdAt: string;
};

export type AnswerRequest = {
  question: string;
  passages: Passage[];
  useModel: boolean;
};

export type AnswerResponse = {
  answer: string;
  citations: ChatCitation[];
  mode: "local" | "ai";
  modelUnavailable?: boolean;
};
