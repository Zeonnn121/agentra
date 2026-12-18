package com.agentra.backend.mcp.service;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import java.net.InetAddress;
import java.net.URI;
import java.util.Locale;

@Component
public class McpUrlValidator {

    private final boolean allowLocalhost;

    public McpUrlValidator(@Value("${agentra.mcp.allow-localhost:false}") boolean allowLocalhost) {
        this.allowLocalhost = allowLocalhost;
    }

    public String validateAndNormalize(String rawUrl) {
        return validateExternalUrl(rawUrl, "MCP server URL", allowLocalhost);
    }

    public String validateWebUrl(String rawUrl) {
        return validateExternalUrl(rawUrl, "URL", allowLocalhost);
    }

    private String validateExternalUrl(String rawUrl, String label, boolean permitLocalhost) {
        if (rawUrl == null || rawUrl.isBlank()) {
            throw new IllegalArgumentException(label + " is required.");
        }

        String trimmed = rawUrl.trim();
        URI uri;
        try {
            uri = URI.create(trimmed);
        } catch (IllegalArgumentException ex) {
            throw new IllegalArgumentException("Invalid " + label + " format.");
        }

        String scheme = uri.getScheme() == null ? "" : uri.getScheme().toLowerCase(Locale.ROOT);
        if (!"https".equals(scheme) && !(permitLocalhost && "http".equals(scheme))) {
            throw new IllegalArgumentException(label + " must use https://.");
        }

        String host = uri.getHost();
        if (host == null || host.isBlank()) {
            throw new IllegalArgumentException(label + " must include a valid host.");
        }

        boolean isLocalHostName = "localhost".equalsIgnoreCase(host) || "127.0.0.1".equals(host) || "::1".equals(host);
        if (isLocalHostName && permitLocalhost) {
            return trimmed;
        }

        try {
            InetAddress[] addresses = InetAddress.getAllByName(host);
            for (InetAddress address : addresses) {
                if (address.isAnyLocalAddress()
                        || address.isLoopbackAddress()
                        || address.isLinkLocalAddress()
                        || address.isSiteLocalAddress()
                        || address.isMulticastAddress()) {
                    throw new IllegalArgumentException(label + " resolves to a restricted internal network address.");
                }
            }
        } catch (IllegalArgumentException ex) {
            throw ex;
        } catch (Exception ex) {
            throw new IllegalArgumentException("Could not resolve host: " + host);
        }

        return trimmed;
    }
}