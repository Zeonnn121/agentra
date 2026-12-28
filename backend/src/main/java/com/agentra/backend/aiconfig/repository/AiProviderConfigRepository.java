package com.agentra.backend.aiconfig.repository;

import com.agentra.backend.aiconfig.entity.AiProvider;
import com.agentra.backend.aiconfig.entity.AiProviderConfig;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public interface AiProviderConfigRepository extends JpaRepository<AiProviderConfig, UUID> {

    Optional<AiProviderConfig> findByCompanyIdAndProvider(UUID companyId, AiProvider provider);

    Optional<AiProviderConfig> findFirstByCompanyIdAndActiveTrueOrderByUpdatedAtDesc(UUID companyId);

    List<AiProviderConfig> findByCompanyIdOrderByUpdatedAtDesc(UUID companyId);

    boolean existsByCompanyIdAndProvider(UUID companyId, AiProvider provider);

    void deleteByCompanyIdAndProvider(UUID companyId, AiProvider provider);
}
