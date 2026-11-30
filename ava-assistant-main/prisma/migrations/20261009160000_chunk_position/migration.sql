-- Posição do trecho dentro do documento (0 = início, onde ficam título e autores).
-- Nula nos materiais antigos; o código cai para a ordem física da tabela nesses casos.
ALTER TABLE "Chunk" ADD COLUMN "position" INTEGER;
