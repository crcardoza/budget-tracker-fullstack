package dev.crcardoza.budget;

import java.math.BigDecimal;
import java.time.LocalDate;
import jakarta.validation.constraints.*;

public record EntryRequest(
        @NotNull EntryType type,
        @NotBlank @Size(max = 120) String description,
        @NotBlank @Size(max = 40) String category,
        @NotNull @DecimalMin("0.01") @DecimalMax("9999999.99")
        @Digits(integer = 7, fraction = 2) BigDecimal amount,
        @NotNull LocalDate date) {

    @AssertTrue(message = "Date must be between 1900 and 2100")
    public boolean isDateInRange() {
        return date == null || (date.getYear() >= 1900 && date.getYear() <= 2100);
    }
}
