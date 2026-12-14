package dev.crcardoza.budget;

import java.net.URI;
import java.time.YearMonth;
import java.time.format.DateTimeParseException;
import java.util.List;
import jakarta.validation.Valid;
import jakarta.validation.constraints.AssertTrue;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api")
public class BudgetController {
    private final BudgetService service;

    public BudgetController(BudgetService service) {
        this.service = service;
    }

    @GetMapping("/transactions")
    public List<BudgetEntry> list(@RequestParam String month) {
        return service.list(parseMonth(month));
    }

    @GetMapping("/summary")
    public BudgetSummary summary(@RequestParam String month) {
        return service.summary(parseMonth(month));
    }

    @PostMapping("/transactions")
    public ResponseEntity<BudgetEntry> create(@Valid @RequestBody EntryRequest request) {
        BudgetEntry entry = service.create(request);
        return ResponseEntity.created(URI.create("/api/transactions/" + entry.id())).body(entry);
    }

    @PutMapping("/transactions/{id}")
    public BudgetEntry update(@PathVariable long id, @Valid @RequestBody EntryRequest request) {
        return service.update(id, request);
    }

    @DeleteMapping("/transactions/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@PathVariable long id) {
        service.delete(id);
    }

    @PostMapping(value = "/demo", consumes = "application/json")
    public List<BudgetEntry> demo(@Valid @RequestBody DemoRequest request) {
        return service.seedDemo();
    }

    private YearMonth parseMonth(String value) {
        try {
            YearMonth month = YearMonth.parse(value);
            if (month.getYear() < 1900 || month.getYear() > 2100) {
                throw new DateTimeParseException("Outside supported range", value, 0);
            }
            return month;
        } catch (DateTimeParseException ex) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Month must be YYYY-MM between 1900 and 2100");
        }
    }

    public record DemoRequest(@AssertTrue(message = "Confirm loading demonstration data") boolean confirm) {
    }
}
