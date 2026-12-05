package com.agentra.backend.rag.repository;

import com.agentra.backend.rag.dto.TextChunk;
import org.springframework.jdbc.core.BatchPreparedStatementSetter;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

import java.sql.PreparedStatement;
import java.sql.SQLException;
import java.util.List;
import java.util.UUID;

@Repository
public class DocumentChunkRepository {

    private final JdbcTemplate jdbcTemplate;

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