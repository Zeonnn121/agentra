package com.agentra.backend.security;

import com.agentra.backend.security.ratelimit.RateLimitFilter;
import jakarta.servlet.DispatcherType;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;

import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.List;

@Configuration
@EnableWebSecurity
@EnableMethodSecurity
public class SecurityConfig {

    private final JwtAuthenticationFilter jwtAuthenticationFilter;
    private final RateLimitFilter rateLimitFilter;
    private final List<String> allowedOrigins;

    public SecurityConfig(
            JwtAuthenticationFilter jwtAuthenticationFilter,
            RateLimitFilter rateLimitFilter,
            @Value("${agentra.cors.allowed-origins:http://localhost:3000,http://localhost:5173}")
            List<String> allowedOrigins
    ) {
        this.jwtAuthenticationFilter = jwtAuthenticationFilter;
        this.rateLimitFilter = rateLimitFilter;
        this.allowedOrigins = allowedOrigins;
    }

    @Bean
    public CorsConfigurationSource corsConfigurationSource() {
        // Public embeddable widget endpoints (domain whitelist enforced per-tenant in WidgetService)
        CorsConfiguration widgetConfig = new CorsConfiguration();
        widgetConfig.setAllowedOriginPatterns(List.of("*"));
        widgetConfig.setAllowedMethods(List.of("GET", "POST", "DELETE", "OPTIONS"));
        widgetConfig.setAllowedHeaders(List.of("Authorization", "Content-Type", "Accept", "Origin", "X-Agentra-Visitor-Token"));
        widgetConfig.setExposedHeaders(List.of("Retry-After", "X-Rate-Limit-Remaining"));
        widgetConfig.setAllowCredentials(false);
        widgetConfig.setMaxAge(3600L);

        // Authenticated Agentra admin dashboard endpoints
        CorsConfiguration dashboardConfig = new CorsConfiguration();
        dashboardConfig.setAllowedOrigins(
                allowedOrigins.stream()
                        .map(String::trim)
                        .filter(origin -> !origin.isEmpty())
                        .toList()
        );
        dashboardConfig.setAllowedMethods(List.of("GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"));
        dashboardConfig.setAllowedHeaders(List.of("Authorization", "Content-Type", "Accept", "Origin", "X-Requested-With"));
        dashboardConfig.setExposedHeaders(List.of("Authorization", "Content-Disposition", "Retry-After", "X-Rate-Limit-Remaining"));
        dashboardConfig.setAllowCredentials(true);
        dashboardConfig.setMaxAge(3600L);

        UrlBasedCorsConfigurationSource source = new UrlBasedCorsConfigurationSource();
        source.registerCorsConfiguration("/api/widget/**", widgetConfig);
        source.registerCorsConfiguration("/api/auth/oauth/google", widgetConfig);
        source.registerCorsConfiguration("/**", dashboardConfig);
        return source;
    }

    @Bean
    public SecurityFilterChain securityFilterChain(HttpSecurity http) throws Exception {
        http
                .cors(cors -> cors.configurationSource(corsConfigurationSource()))
                .csrf(AbstractHttpConfigurer::disable)
                .sessionManagement(session ->
                        session.sessionCreationPolicy(SessionCreationPolicy.STATELESS)
                )
                .exceptionHandling(exceptions -> exceptions
                        .authenticationEntryPoint((request, response, authException) -> {
                            response.setStatus(HttpServletResponse.SC_UNAUTHORIZED);
                            response.setContentType(MediaType.APPLICATION_JSON_VALUE);
                            String body = """
                                    {"timestamp":"%s","status":401,"error":"Unauthorized","message":"Authentication is required to access this resource.","path":"%s"}
                                    """.formatted(OffsetDateTime.now(ZoneOffset.UTC), request.getRequestURI());
                            response.getWriter().write(body);
                        })
                        .accessDeniedHandler((request, response, accessDeniedException) -> {
                            response.setStatus(HttpServletResponse.SC_FORBIDDEN);
                            response.setContentType(MediaType.APPLICATION_JSON_VALUE);
                            String body = """
                                    {"timestamp":"%s","status":403,"error":"Forbidden","message":"You do not have permission to access this resource.","path":"%s"}
                                    """.formatted(OffsetDateTime.now(ZoneOffset.UTC), request.getRequestURI());
                            response.getWriter().write(body);
                        })
                )
                .authorizeHttpRequests(auth -> auth
                        .dispatcherTypeMatchers(DispatcherType.ASYNC).permitAll()
                        .requestMatchers("/api/mcp-servers/**").hasRole("COMPANY_ADMIN")
                        .requestMatchers(HttpMethod.OPTIONS, "/**").permitAll()
                        .requestMatchers(HttpMethod.POST, "/api/companies").permitAll()
                        .requestMatchers(HttpMethod.POST, "/api/auth/register", "/api/auth/login", "/api/auth/oauth/google").permitAll()
                        .requestMatchers(HttpMethod.POST, "/api/super-admin/login").permitAll()
                        .requestMatchers(HttpMethod.GET, "/widget.js").permitAll()
                        .requestMatchers("/error").permitAll()
                        .requestMatchers("/api/widget/**").permitAll()
                        .requestMatchers(HttpMethod.GET, "/api/companies").hasRole("SUPER_ADMIN")
                        .requestMatchers(HttpMethod.GET, "/api/companies/me").hasRole("COMPANY_ADMIN")
                        .requestMatchers("/api/ai-config/**").hasRole("COMPANY_ADMIN")
                        .requestMatchers(HttpMethod.POST, "/api/documents/*/reprocess").hasRole("COMPANY_ADMIN")
                        .requestMatchers(HttpMethod.POST, "/api/documents", "/api/documents/upload", "/api/documents/url").hasAnyRole("COMPANY_ADMIN", "MANAGER")
                        .requestMatchers(HttpMethod.PATCH, "/api/documents/**").hasRole("COMPANY_ADMIN")
                        .requestMatchers(HttpMethod.DELETE, "/api/documents/**").hasRole("COMPANY_ADMIN")
                        .requestMatchers(HttpMethod.GET, "/api/documents/**").hasAnyRole("COMPANY_ADMIN", "MANAGER", "EMPLOYEE")
                        .requestMatchers("/api/users", "/api/users/**").hasRole("COMPANY_ADMIN")
                        .requestMatchers(HttpMethod.GET, "/api/agents/me").hasAnyRole("COMPANY_ADMIN", "MANAGER", "EMPLOYEE")
                        .requestMatchers(HttpMethod.PATCH, "/api/agents/me").hasRole("COMPANY_ADMIN")
                        .requestMatchers(HttpMethod.POST, "/api/chat").hasAnyRole("COMPANY_ADMIN", "MANAGER", "EMPLOYEE")
                        .requestMatchers("/api/chat/**").hasAnyRole("COMPANY_ADMIN", "MANAGER", "EMPLOYEE")
                        .anyRequest().authenticated()
                )
                .addFilterBefore(jwtAuthenticationFilter, UsernamePasswordAuthenticationFilter.class)
                .addFilterAfter(rateLimitFilter, JwtAuthenticationFilter.class);

        return http.build();
    }
}