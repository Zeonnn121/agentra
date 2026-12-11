package com.agentra.backend.tool.builtin;

import com.agentra.backend.chat.model.AgentExecutionContext;
import com.agentra.backend.document.entity.Document;
import com.agentra.backend.document.repository.DocumentRepository;
import com.agentra.backend.tool.AgentTool;
import com.agentra.backend.tool.ToolExecutionResult;
import org.springframework.stereotype.Component;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@Component
public class ListCompanyDocumentsTool implements AgentTool {

    private final DocumentRepository documentRepository;

    public ListCompanyDocumentsTool(DocumentRepository documentRepository) {
        this.documentRepository = documentRepository;
    }

    @Override
    public String name() {
        return "list_company_documents";
    }

    @Override
    public String description() {
        return "Lists the names of all indexed documents currently available in the company's knowledge base.";
    }

    @Override
    public Map<String, Object> parametersSchema() {
        return null;
    }

    @Override
    public boolean requiresAuth() {
        return false;
    }

    @Override
    public ToolExecutionResult execute(AgentExecutionContext context, Map<String, Object> arguments) {
        List<Document> docs = documentRepository.findAllByCompanyIdOrderByCreatedAtDesc(context.companyId());

        List<Map<String, Object>> completedDocs = docs.stream()
                .filter(doc -> doc.getStatus() != null && "COMPLETED".equalsIgnoreCase(doc.getStatus().toString()))
                .map(doc -> {
                    Map<String, Object> info = new LinkedHashMap<>();
                    info.put("fileName", doc.getFileName());
                    info.put("uploadedAt", doc.getCreatedAt() != null ? doc.getCreatedAt().toString() : "");
                    return info;
                })
                .toList();

        return ToolExecutionResult.of(Map.of(
                "count", completedDocs.size(),
                "documents", completedDocs
        ));
    }
}