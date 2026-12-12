package com.agentra.backend.mcp.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.PrePersist;
import jakarta.persistence.PreUpdate;
import jakarta.persistence.Table;

import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.UUID;

@Entity
@Table(name = "mcp_server_configs")
public class McpServerConfig {

    @Id
    private UUID id;

    @Column(name = "company_id", nullable = false)
    private UUID companyId;

    @Column(name = "name", nullable = false, length = 120)
    private String name;

    @Column(name = "server_url", nullable = false, columnDefinition = "TEXT")
    private String serverUrl;

    @Column(name = "encrypted_auth_header", columnDefinition = "TEXT")
    private String encryptedAuthHeader;

    @Column(name = "allow_in_public_widget", nullable = false)
    private boolean allowInPublicWidget = false;

    @Column(name = "is_active", nullable = false)
    private boolean isActive = true;

    @Column(name = "created_at", nullable = false)
    private OffsetDateTime createdAt;

    @Column(name = "updated_at", nullable = false)
    private OffsetDateTime updatedAt;

    protected McpServerConfig() {
    }

    public McpServerConfig(
            UUID companyId,
            String name,
            String serverUrl,
            String encryptedAuthHeader,
            boolean allowInPublicWidget,
            boolean isActive
    ) {
        this.companyId = companyId;
        this.name = name;
        this.serverUrl = serverUrl;
        this.encryptedAuthHeader = encryptedAuthHeader;
        this.allowInPublicWidget = allowInPublicWidget;
        this.isActive = isActive;
    }

    @PrePersist
    protected void onCreate() {
        if (this.id == null) {
            this.id = UUID.randomUUID();
        }
        OffsetDateTime now = OffsetDateTime.now(ZoneOffset.UTC);
        if (this.createdAt == null) {
            this.createdAt = now;
        }
        this.updatedAt = now;
    }

    @PreUpdate
    protected void onUpdate() {
        this.updatedAt = OffsetDateTime.now(ZoneOffset.UTC);
    }

    public UUID getId() { return id; }
    public UUID getCompanyId() { return companyId; }
    public String getName() { return name; }
    public void setName(String name) { this.name = name; }
    public String getServerUrl() { return serverUrl; }
    public void setServerUrl(String serverUrl) { this.serverUrl = serverUrl; }
    public String getEncryptedAuthHeader() { return encryptedAuthHeader; }
    public void setEncryptedAuthHeader(String encryptedAuthHeader) { this.encryptedAuthHeader = encryptedAuthHeader; }
    public boolean isAllowInPublicWidget() { return allowInPublicWidget; }
    public void setAllowInPublicWidget(boolean allowInPublicWidget) { this.allowInPublicWidget = allowInPublicWidget; }
    public boolean isActive() { return isActive; }
    public void setActive(boolean active) { isActive = active; }
    public OffsetDateTime getCreatedAt() { return createdAt; }
    public OffsetDateTime getUpdatedAt() { return updatedAt; }
}