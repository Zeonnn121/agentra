package com.agentra.backend.security.ratelimit;

import com.agentra.backend.security.AuthenticatedUser;
import io.github.bucket4j.ConsumptionProbe;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.util.ArrayList;
import java.util.List;

@Component
public class RateLimitFilter extends OncePerRequestFilter {

    private static final Logger log = LoggerFactory.getLogger(RateLimitFilter.class);
    private static final String HEADER_REMAINING = "X-Rate-Limit-Remaining";
    private static final String HEADER_RETRY_AFTER = "Retry-After";

    private final RateLimitProperties properties;
    private final RateLimitService rateLimitService;

    public RateLimitFilter(RateLimitProperties properties, RateLimitService rateLimitService) {
        this.properties = properties;
        this.rateLimitService = rateLimitService;
    }

    @Override
    protected boolean shouldNotFilter(HttpServletRequest request) {
        if (!properties.isEnabled()) {
            return true;
        }
        if (HttpMethod.OPTIONS.matches(request.getMethod())) {
            return true;
        }
        String path = extractPath(request);
        return "/widget.js".equals(path)
                || "/actuator/health".equals(path)
                || "/error".equals(path);
    }

    @Override
    protected void doFilterInternal(
            HttpServletRequest request,
            HttpServletResponse response,
            FilterChain filterChain
    ) throws ServletException, IOException {
        if (!HttpMethod.POST.matches(request.getMethod())) {
            filterChain.doFilter(request, response);
            return;
        }

        String path = extractPath(request);
        List<BucketRule> rules = resolveRules(request, path);
        if (rules.isEmpty()) {
            filterChain.doFilter(request, response);
            return;
        }

        long minRemaining = Long.MAX_VALUE;
        for (BucketRule rule : rules) {
            ConsumptionProbe probe = rateLimitService.tryConsume(rule.key(), rule.capacityPerMinute());
            if (!probe.isConsumed()) {
                writeTooManyRequests(request, response, path, rule.key(), probe);
                return;
            }
            minRemaining = Math.min(minRemaining, probe.getRemainingTokens());
        }

        if (minRemaining != Long.MAX_VALUE) {
            response.setHeader(HEADER_REMAINING, String.valueOf(minRemaining));
        }

        filterChain.doFilter(request, response);
    }

    private List<BucketRule> resolveRules(HttpServletRequest request, String path) {
        List<BucketRule> rules = new ArrayList<>(2);

        if (isAuthRoute(path)) {
            String ip = resolveClientIp(request);
            rules.add(new BucketRule("auth:" + ip, properties.getAuthPerMinute()));
            return rules;
        }

        String widgetEmbedKey = extractWidgetChatEmbedKey(path);
        if (widgetEmbedKey != null) {
            String ip = resolveClientIp(request);
            rules.add(new BucketRule("widget-chat-ip:" + ip, properties.getWidgetChatIpPerMinute()));
            rules.add(new BucketRule("widget-chat-key:" + widgetEmbedKey, properties.getWidgetChatTenantPerMinute()));
            return rules;
        }

        if ("/api/chat".equals(path) || "/api/chat/stream".equals(path)) {
            AuthenticatedUser user = currentAuthenticatedUser();
            if (user != null) {
                if (user.userId() != null) {
                    rules.add(new BucketRule("chat-user:" + user.userId(), properties.getAuthChatUserPerMinute()));
                }
                if (user.companyId() != null) {
                    rules.add(new BucketRule("chat-company:" + user.companyId(), properties.getAuthChatCompanyPerMinute()));
                }
            }
            return rules;
        }

        if ("/api/documents".equals(path)
                || "/api/documents/upload".equals(path)
                || "/api/documents/url".equals(path)) {
            AuthenticatedUser user = currentAuthenticatedUser();
            if (user != null && user.companyId() != null) {
                rules.add(new BucketRule("doc-upload:" + user.companyId(), properties.getDocumentUploadCompanyPerMinute()));
            }
            return rules;
        }

        return rules;
    }

    private boolean isAuthRoute(String path) {
        if ("/api/auth/login".equals(path)
                || "/api/auth/register".equals(path)
                || path.startsWith("/api/auth/oauth/")) {
            return true;
        }
        // Matches /api/widget/{embedKey}/auth/**
        if (path.startsWith("/api/widget/")) {
            String remainder = path.substring("/api/widget/".length());
            int slashIdx = remainder.indexOf('/');
            if (slashIdx > 0) {
                String afterKey = remainder.substring(slashIdx);
                return afterKey.startsWith("/auth/");
            }
        }
        return false;
    }

    private String extractWidgetChatEmbedKey(String path) {
        if (!path.startsWith("/api/widget/")) {
            return null;
        }
        String suffix = null;
        if (path.endsWith("/chat/stream")) {
            suffix = "/chat/stream";
        } else if (path.endsWith("/chat")) {
            suffix = "/chat";
        }
        if (suffix == null) {
            return null;
        }
        String middle = path.substring("/api/widget/".length(), path.length() - suffix.length());
        if (middle.isEmpty() || middle.contains("/")) {
            return null;
        }
        return middle;
    }

    private AuthenticatedUser currentAuthenticatedUser() {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        if (authentication == null || !authentication.isAuthenticated()) {
            return null;
        }
        Object principal = authentication.getPrincipal();
        return (principal instanceof AuthenticatedUser user) ? user : null;
    }

    private String resolveClientIp(HttpServletRequest request) {
        String forwarded = request.getHeader("X-Forwarded-For");
        if (forwarded != null && !forwarded.isBlank()) {
            String first = forwarded.split(",")[0].trim();
            if (!first.isEmpty()) {
                return first;
            }
        }
        return request.getRemoteAddr();
    }

    private String extractPath(HttpServletRequest request) {
        String uri = request.getRequestURI();
        String contextPath = request.getContextPath();
        if (contextPath != null && !contextPath.isEmpty() && uri.startsWith(contextPath)) {
            uri = uri.substring(contextPath.length());
        }
        if (uri.length() > 1 && uri.endsWith("/")) {
            uri = uri.substring(0, uri.length() - 1);
        }
        return uri;
    }

    private void writeTooManyRequests(
            HttpServletRequest request,
            HttpServletResponse response,
            String path,
            String bucketKey,
            ConsumptionProbe probe
    ) throws IOException {
        long retryAfterSeconds = Math.max(1L, (long) Math.ceil(probe.getNanosToWaitForRefill() / 1_000_000_000.0));
        log.warn("Rate limit exceeded on {} {} for bucketKey={} retryAfterSeconds={}",
                request.getMethod(), path, bucketKey, retryAfterSeconds);

        response.setStatus(HttpStatus.TOO_MANY_REQUESTS.value());
        response.setContentType(MediaType.APPLICATION_JSON_VALUE);
        response.setHeader(HEADER_RETRY_AFTER, String.valueOf(retryAfterSeconds));
        response.setHeader(HEADER_REMAINING, "0");

        String body = """
                {"status":429,"error":"Too Many Requests","message":"Rate limit exceeded. Please try again in %d seconds.","retryAfterSeconds":%d}
                """.formatted(retryAfterSeconds, retryAfterSeconds);
        response.getWriter().write(body);
    }

    private record BucketRule(String key, int capacityPerMinute) {
    }
}
