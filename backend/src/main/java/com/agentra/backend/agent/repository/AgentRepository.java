package com.agentra.backend.agent.repository;

import com.agentra.backend.agent.entity.Agent;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.UUID;

@Repository
public interface AgentRepository extends JpaRepository<Agent, UUID> {

    List<Agent> findByCompanyId(UUID companyId);

    boolean existsByCompanyId(UUID companyId);
}