package com.agentra.backend.company.dto;

import com.agentra.backend.company.entity.Company;

import java.time.OffsetDateTime;
import java.util.UUID;

public record CompanyResponse(
        UUID id,
        String name,
        String slug,
        OffsetDateTime createdAt,
        OffsetDateTime updatedAt
) {
    public static CompanyResponse from(Company company) {
        return new CompanyResponse(
                company.getId(),
                company.getName(),
                company.getSlug(),
                company.getCreatedAt(),
                company.getUpdatedAt()
        );
    }
}