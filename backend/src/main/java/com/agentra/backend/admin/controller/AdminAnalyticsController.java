package com.agentra.backend.admin.controller;

import com.agentra.backend.admin.dto.AdminAnalyticsResponse;
import com.agentra.backend.admin.dto.AuditLogPageResponse;
import com.agentra.backend.admin.service.AdminAnalyticsService;
import com.agentra.backend.security.AuthenticatedUser;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/admin")
public class AdminAnalyticsController {

    private final AdminAnalyticsService adminAnalyticsService;

    public AdminAnalyticsController(AdminAnalyticsService adminAnalyticsService) {
        this.adminAnalyticsService = adminAnalyticsService;
    }

    @GetMapping("/analytics")
    public ResponseEntity<AdminAnalyticsResponse> getAnalytics(
            @AuthenticationPrincipal AuthenticatedUser currentUser,
            @RequestParam(value = "days", defaultValue = "30") int days
    ) {
        return ResponseEntity.ok(adminAnalyticsService.getAnalytics(currentUser.companyId(), days));
    }

    @GetMapping("/audit-logs")
    public ResponseEntity<AuditLogPageResponse> getAuditLogs(
            @AuthenticationPrincipal AuthenticatedUser currentUser,
            @RequestParam(value = "action", required = false) String action,
            @RequestParam(value = "page", defaultValue = "0") int page,
            @RequestParam(value = "size", defaultValue = "25") int size
    ) {
        return ResponseEntity.ok(
                adminAnalyticsService.getAuditLogs(currentUser.companyId(), action, page, size)
        );
    }
}
