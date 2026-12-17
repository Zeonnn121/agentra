package com.agentra.backend.chat.repository;

import com.agentra.backend.chat.entity.ChatSession;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface ChatSessionRepository extends JpaRepository<ChatSession, UUID> {

    List<ChatSession> findAllByCompanyIdAndUserIdOrderByUpdatedAtDesc(UUID companyId, UUID userId);

    Optional<ChatSession> findByIdAndCompanyIdAndUserId(UUID id, UUID companyId, UUID userId);

    Optional<ChatSession> findByIdAndCompanyIdAndUserIdIsNullAndVisitorToken(
            UUID id,
            UUID companyId,
            String visitorToken
    );

    void deleteAllByCompanyIdAndUserId(UUID companyId, UUID userId);
}
