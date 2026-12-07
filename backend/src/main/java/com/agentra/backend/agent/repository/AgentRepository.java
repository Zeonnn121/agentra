package com.agentra.backend.agent.repository;

import com.agentra.backend.agent.entity.Agent;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.Optional;
import java.util.UUID;

@Repository
public interface AgentRepository extends JpaRepository<Agent, UUID> {

    Optional<Agent> findByCompanyId(UUID companyId);
    Optional<Agent> findByEmbedKey(String embedKey);
    boolean existsByCompanyId(UUID companyId);
}