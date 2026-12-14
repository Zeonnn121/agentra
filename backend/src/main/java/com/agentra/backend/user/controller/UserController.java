package com.agentra.backend.user.controller;

import com.agentra.backend.security.AuthenticatedUser;
import com.agentra.backend.user.dto.CreateTeamMemberRequest;
import com.agentra.backend.user.dto.UpdateTeamMemberRequest;
import com.agentra.backend.user.dto.UpdateUserAccessRequest;
import com.agentra.backend.user.dto.UserResponse;
import com.agentra.backend.user.service.TeamService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/users")
public class UserController {

    private final TeamService teamService;

    public UserController(TeamService teamService) {
        this.teamService = teamService;
    }

    // COMPANY_ADMIN only (enforced in SecurityConfig)
    @GetMapping
    public ResponseEntity<List<UserResponse>> listMembers(
            @AuthenticationPrincipal AuthenticatedUser currentUser
    ) {
        return ResponseEntity.ok(teamService.listMembers(currentUser.companyId()));
    }

    @PostMapping
    public ResponseEntity<UserResponse> createMember(
            @Valid @RequestBody CreateTeamMemberRequest request,
            @AuthenticationPrincipal AuthenticatedUser currentUser
    ) {
        UserResponse response = teamService.createMember(currentUser.companyId(), request);
        return ResponseEntity.status(HttpStatus.CREATED).body(response);
    }

    @PatchMapping("/{id}")
    public ResponseEntity<UserResponse> updateMember(
            @PathVariable UUID id,
            @Valid @RequestBody UpdateTeamMemberRequest request,
            @AuthenticationPrincipal AuthenticatedUser currentUser
    ) {
        UserResponse response = teamService.updateMember(
                currentUser.companyId(),
                currentUser.userId(),
                id,
                request
        );
        return ResponseEntity.ok(response);
    }

    @PatchMapping("/{userId}/access")
    public ResponseEntity<UserResponse> updateUserAccess(
            @PathVariable UUID userId,
            @Valid @RequestBody UpdateUserAccessRequest request,
            @AuthenticationPrincipal AuthenticatedUser currentUser
    ) {
        UserResponse response = teamService.updateUserAccess(
                currentUser.companyId(),
                currentUser.userId(),
                userId,
                request
        );
        return ResponseEntity.ok(response);
    }
}
