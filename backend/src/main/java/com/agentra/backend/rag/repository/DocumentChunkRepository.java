package com.agentra.backend.rag.repository;

import com.agentra.backend.chat.model.AgentExecutionContext;
import com.agentra.backend.rag.dto.TextChunk;
import org.springframework.jdbc.core.BatchPreparedStatementSetter;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;
import com.agentra.backend.rag.dto.RetrievedChunk;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.transaction.annotation.Transactional;
import java.sql.PreparedStatement;
import java.sql.SQLException;
import java.util.List;
import java.util.UUID;

@Repository
public class DocumentChunkRepository {

    private final JdbcTemplate jdbcTemplate;
    private static final Logger log = LoggerFactory.getLogger(DocumentChunkRepository.class);
    public DocumentChunkRepository(JdbcTemplate jdbcTemplate) {
        this.jdbcTemplate = jdbcTemplate;
    }

    public int deleteByCompanyIdAndDocumentId(UUID companyId, UUID documentId) {
        String sql = "DELETE FROM document_chunks WHERE company_id = ? AND document_id = ?";
        return jdbcTemplate.update(sql, companyId, documentId);
    }

    public void batchInsert(
            UUID companyId,
            UUID documentId,
            String fileName,
            List<TextChunk> chunks,
            List<float[]> embeddings
    ) {
        if (chunks.size() != embeddings.size()) {
            throw new IllegalArgumentException("Chunks and embeddings count mismatch.");
        }

        String sql = """
                INSERT INTO document_chunks (
                    id, company_id, document_id, chunk_index, content, embedding, metadata, created_at
                )
                VALUES (?, ?, ?, ?, ?, CAST(? AS vector), CAST(? AS jsonb), NOW())
                """;

        jdbcTemplate.batchUpdate(sql, new BatchPreparedStatementSetter() {
            @Override
            public void setValues(PreparedStatement ps, int i) throws SQLException {
                TextChunk chunk = chunks.get(i);
                float[] vector = embeddings.get(i);

                ps.setObject(1, UUID.randomUUID());
                ps.setObject(2, companyId);
                ps.setObject(3, documentId);
                ps.setInt(4, chunk.chunkIndex());
                ps.setString(5, chunk.content());
                ps.setString(6, toPgVectorLiteral(vector));
                ps.setString(7, buildMetadataJson(fileName, chunk.pageNumber(), chunk.charCount()));
            }

            @Override
            public int getBatchSize() {
                return chunks.size();
            }
        });
    }
    @Transactional(readOnly = true)
    public List<RetrievedChunk> findHybridChunks(
            AgentExecutionContext context,
            float[] queryEmbedding,
            String queryText,
            int topK,
            double similarityThreshold
    ) {
        // Ensures HNSW continues scanning when filtering by company_id in multi-tenant tables (pgvector 0.8+)
        try {
            jdbcTemplate.execute("SET LOCAL hnsw.iterative_scan = relaxed_order");
        } catch (Exception ex) {
            log.debug("Could not set hnsw.iterative_scan (older pgvector version?): {}", ex.getMessage());
        }

        String vectorLiteral = toPgVectorLiteral(queryEmbedding);
        boolean isAdmin = context.isAdmin();
        int candidateLimit = Math.max(topK * 3, 20);
        String safeQuery = queryText == null ? "" : queryText.trim();

        String sql = """
                WITH eligible AS (
                    SELECT
                        c.id,
                        c.document_id,
                        d.file_name,
                        c.chunk_index,
                        COALESCE((c.metadata->>'pageNumber')::integer, 1) AS page_number,
                        c.content,
                        c.embedding,
                        c.search_vector
                    FROM document_chunks c
                    INNER JOIN documents d
                        ON d.id = c.document_id
                       AND d.company_id = c.company_id
                    WHERE c.company_id = ?
                      AND d.status = 'COMPLETED'
                      AND d.min_clearance_level <= ?
                      AND (d.department IS NULL OR ? = TRUE OR LOWER(d.department) = LOWER(CAST(? AS VARCHAR)))
                      AND (d.owner_user_id IS NULL OR ? = TRUE OR d.owner_user_id = CAST(? AS UUID))
                ),
                vector_candidates AS (
                    SELECT
                        e.id,
                        e.document_id,
                        e.file_name,
                        e.chunk_index,
                        e.page_number,
                        e.content,
                        1 - (e.embedding <=> CAST(? AS vector)) AS similarity,
                        ROW_NUMBER() OVER (ORDER BY e.embedding <=> CAST(? AS vector) ASC) AS vec_rank
                    FROM eligible e
                    WHERE (1 - (e.embedding <=> CAST(? AS vector))) >= ?
                    ORDER BY e.embedding <=> CAST(? AS vector) ASC
                    LIMIT ?
                ),
                fts_query AS (
                    SELECT websearch_to_tsquery('english', COALESCE(?, '')) AS q
                ),
                fts_candidates AS (
                    SELECT
                        e.id,
                        e.document_id,
                        e.file_name,
                        e.chunk_index,
                        e.page_number,
                        e.content,
                        1 - (e.embedding <=> CAST(? AS vector)) AS similarity,
                        ROW_NUMBER() OVER (ORDER BY ts_rank_cd(e.search_vector, fq.q) DESC) AS fts_rank
                    FROM eligible e
                    CROSS JOIN fts_query fq
                    WHERE fq.q <> ''::tsquery
                      AND e.search_vector @@ fq.q
                    ORDER BY ts_rank_cd(e.search_vector, fq.q) DESC
                    LIMIT ?
                )
                SELECT
                    COALESCE(v.id, f.id) AS id,
                    COALESCE(v.document_id, f.document_id) AS document_id,
                    COALESCE(v.file_name, f.file_name) AS file_name,
                    COALESCE(v.chunk_index, f.chunk_index) AS chunk_index,
                    COALESCE(v.page_number, f.page_number) AS page_number,
                    COALESCE(v.content, f.content) AS content,
                    COALESCE(v.similarity, f.similarity, 0.0) AS similarity,
                    (COALESCE(1.0 / (60 + v.vec_rank), 0.0) + COALESCE(1.0 / (60 + f.fts_rank), 0.0)) AS rrf_score
                FROM vector_candidates v
                FULL OUTER JOIN fts_candidates f ON v.id = f.id
                ORDER BY rrf_score DESC, similarity DESC
                LIMIT ?
                """;

        return jdbcTemplate.query(
                sql,
                (rs, rowNum) -> new RetrievedChunk(
                        rs.getObject("id", UUID.class),
                        rs.getObject("document_id", UUID.class),
                        rs.getString("file_name"),
                        rs.getInt("chunk_index"),
                        rs.getInt("page_number"),
                        rs.getString("content"),
                        rs.getDouble("similarity")
                ),
                context.companyId(),
                context.clearanceLevel(),
                isAdmin,
                context.department(),
                isAdmin,
                context.userId(),
                vectorLiteral,
                vectorLiteral,
                vectorLiteral,
                similarityThreshold,
                vectorLiteral,
                candidateLimit,
                safeQuery,
                vectorLiteral,
                candidateLimit,
                topK
        );
    }

    @Transactional(readOnly = true)
    public List<RetrievedChunk> findSimilarChunks(
            AgentExecutionContext context,
            float[] queryEmbedding,
            int topK,
            double similarityThreshold
    ) {
        return findHybridChunks(context, queryEmbedding, "", topK, similarityThreshold);
    }
    public static String toPgVectorLiteral(float[] vector) {
        StringBuilder sb = new StringBuilder(vector.length * 10);
        sb.append('[');
        for (int i = 0; i < vector.length; i++) {
            if (i > 0) {
                sb.append(',');
            }
            sb.append(vector[i]);
        }
        sb.append(']');
        return sb.toString();
    }

    private String buildMetadataJson(String fileName, int pageNumber, int charCount) {
        return "{\"fileName\":\"" + escapeJson(fileName)
                + "\",\"pageNumber\":" + pageNumber
                + ",\"charCount\":" + charCount + "}";
    }

    private String escapeJson(String value) {
        if (value == null) {
            return "";
        }
        return value
                .replace("\\", "\\\\")
                .replace("\"", "\\\"")
                .replace("\n", "\\n")
                .replace("\r", "\\r")
                .replace("\t", "\\t");
    }
}