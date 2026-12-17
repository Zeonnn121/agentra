package com.agentra.backend.security.ratelimit;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.stereotype.Component;

@Component
@ConfigurationProperties(prefix = "agentra.rate-limit")
public class RateLimitProperties {

    private boolean enabled = true;
    private int authPerMinute = 10;
    private int widgetChatIpPerMinute = 15;
    private int widgetChatTenantPerMinute = 100;
    private int authChatUserPerMinute = 30;
    private int authChatCompanyPerMinute = 200;
    private int documentUploadCompanyPerMinute = 10;

    public boolean isEnabled() {
        return enabled;
    }

    public void setEnabled(boolean enabled) {
        this.enabled = enabled;
    }

    public int getAuthPerMinute() {
        return authPerMinute;
    }

    public void setAuthPerMinute(int authPerMinute) {
        this.authPerMinute = authPerMinute;
    }

    public int getWidgetChatIpPerMinute() {
        return widgetChatIpPerMinute;
    }

    public void setWidgetChatIpPerMinute(int widgetChatIpPerMinute) {
        this.widgetChatIpPerMinute = widgetChatIpPerMinute;
    }

    public int getWidgetChatTenantPerMinute() {
        return widgetChatTenantPerMinute;
    }

    public void setWidgetChatTenantPerMinute(int widgetChatTenantPerMinute) {
        this.widgetChatTenantPerMinute = widgetChatTenantPerMinute;
    }

    public int getAuthChatUserPerMinute() {
        return authChatUserPerMinute;
    }

    public void setAuthChatUserPerMinute(int authChatUserPerMinute) {
        this.authChatUserPerMinute = authChatUserPerMinute;
    }

    public int getAuthChatCompanyPerMinute() {
        return authChatCompanyPerMinute;
    }

    public void setAuthChatCompanyPerMinute(int authChatCompanyPerMinute) {
        this.authChatCompanyPerMinute = authChatCompanyPerMinute;
    }

    public int getDocumentUploadCompanyPerMinute() {
        return documentUploadCompanyPerMinute;
    }

    public void setDocumentUploadCompanyPerMinute(int documentUploadCompanyPerMinute) {
        this.documentUploadCompanyPerMinute = documentUploadCompanyPerMinute;
    }
}
