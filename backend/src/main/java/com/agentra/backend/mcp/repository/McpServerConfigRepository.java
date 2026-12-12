package com.agentra.backend.mcp.repository;

import com.agentra.backend.mcp.entity.McpServerConfig;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface McpServerConfigRepository extends JpaRepository<McpServerConfig, UUID> {

    List<McpServerConfig> findAllByCompanyIdOrderByCreatedAtDesc(UUID companyId);

    List<McpServerConfig> findAllByCompanyIdAndIsActiveTrue(UUID companyId);

    Optional<McpServerConfig> findByIdAndCompanyId(UUID id, UUID companyId);
}