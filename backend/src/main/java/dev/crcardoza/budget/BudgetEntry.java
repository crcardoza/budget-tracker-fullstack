package dev.crcardoza.budget;

import java.math.BigDecimal;
import java.time.LocalDate;

public record BudgetEntry(long id, EntryType type, String description, String category,
                          BigDecimal amount, LocalDate date) {
}
