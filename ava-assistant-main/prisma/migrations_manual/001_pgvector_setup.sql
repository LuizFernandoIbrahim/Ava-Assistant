-- Rodar manualmente (ou colar dentro de uma migration vazia do Prisma)
-- ANTES da primeira `prisma migrate dev`, porque o tipo "vector" precisa
-- existir no banco antes do Prisma tentar criar a coluna
-- Unsupported("vector(768)") da tabela Chunk.

CREATE EXTENSION IF NOT EXISTS vector;

-- Depois que a tabela "Chunk" existir (via `prisma migrate dev`), crie o
-- índice de busca por similaridade. ivfflat é um bom começo para volume
-- pequeno/médio (até ~1M chunks); para volumes maiores, considerar HNSW:
-- `USING hnsw (embedding vector_cosine_ops)`.

-- CREATE INDEX chunk_embedding_idx ON "Chunk"
--   USING ivfflat (embedding vector_cosine_ops)
--   WITH (lists = 100);

-- A query de busca por similaridade usada em lib/store.js (searchChunks):
--
-- SELECT "text"
-- FROM "Chunk"
-- WHERE "courseId" = $1
-- ORDER BY embedding <=> $2::vector
-- LIMIT 5;
