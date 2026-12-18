package com.agentra.backend.chat.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record MessageFeedbackRequest(
        @NotBlank(message = "Feedback is required (UP, DOWN, or NONE).")
        String feedback,

        @Size(max = 500, message = "Feedback comment must not exceed 500 characters.")
        String comment
) {
}
