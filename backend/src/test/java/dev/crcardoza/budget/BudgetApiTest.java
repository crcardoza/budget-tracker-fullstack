package dev.crcardoza.budget;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.YearMonth;
import java.util.List;
import java.util.concurrent.CompletableFuture;
import java.util.stream.IntStream;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.jdbc.core.JdbcTemplate;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import static org.assertj.core.api.Assertions.assertThat;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT, properties = {
        "spring.datasource.url=jdbc:h2:mem:budget-test;DB_CLOSE_DELAY=-1",
        "server.address=127.0.0.1"
})
class BudgetApiTest {
    @LocalServerPort int port;
    @Autowired JdbcTemplate jdbc;
    private final HttpClient http = HttpClient.newHttpClient();
    private final JsonMapper json = JsonMapper.builder().build();

    @BeforeEach
    void cleanLedger() {
        jdbc.update("DELETE FROM budget_transactions");
    }

    @Test
    void completeCrudPreservesPreciseAmountsAndMonthIsolation() throws Exception {
        HttpResponse<String> created = request("POST", "/api/transactions",
                entry("INCOME", "Pay", "Work", "0.30", "2026-12-01"));
        assertThat(created.statusCode()).isEqualTo(201);
        long id = json.readTree(created.body()).get("id").asLong();
        assertThat(created.headers().firstValue("Location")).contains("/api/transactions/" + id);
        assertThat(request("POST", "/api/transactions",
                entry("EXPENSE", "Tea", "Food", "0.10", "2026-12-02")).statusCode()).isEqualTo(201);
        request("POST", "/api/transactions", entry("EXPENSE", "Other month", "Food", "99.00", "2026-11-02"));
        JsonNode summary = json.readTree(request("GET", "/api/summary?month=2026-12", null).body());
        assertThat(summary.get("balance").decimalValue()).isEqualByComparingTo("0.20");
        assertThat(summary.get("count").asInt()).isEqualTo(2);
        assertThat(summary.get("categories").get(0).get("amount").decimalValue()).isEqualByComparingTo("0.10");
        assertThat(request("PUT", "/api/transactions/" + id,
                entry("INCOME", "Updated pay", "Work", "5.50", "2026-12-03")).statusCode()).isEqualTo(200);
        assertThat(request("GET", "/api/transactions?month=2026-12", null).body()).contains("Updated pay");
        assertThat(request("DELETE", "/api/transactions/" + id, null).statusCode()).isEqualTo(204);
        assertThat(request("DELETE", "/api/transactions/" + id, null).statusCode()).isEqualTo(404);
    }

    @Test
    void rejectsInvalidMoneyAndMissingFieldsWithoutWritingRows() throws Exception {
        for (String invalid : List.of("0", "-5", "1.001", "10000000.00")) {
            assertThat(request("POST", "/api/transactions",
                    entry("EXPENSE", "Test", "Food", invalid, "2026-12-01")).statusCode()).isEqualTo(400);
        }
        assertThat(request("POST", "/api/transactions", "{}").statusCode()).isEqualTo(400);
        assertThat(request("POST", "/api/transactions",
                entry("EXPENSE", " ", "Food", "1.00", "2026-12-01")).statusCode()).isEqualTo(400);
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM budget_transactions", Long.class)).isZero();
    }

    @Test
    void reportsInvalidDateMonthAndUnknownType() throws Exception {
        assertThat(request("POST", "/api/transactions",
                entry("GIFT", "Test", "Food", "1.00", "2026-12-01")).statusCode()).isEqualTo(400);
        assertThat(request("POST", "/api/transactions",
                entry("EXPENSE", "Test", "Food", "1.00", "2200-12-01")).statusCode()).isEqualTo(400);
        assertThat(request("GET", "/api/transactions?month=bad", null).statusCode()).isEqualTo(400);
        assertThat(request("GET", "/api/summary?month=1800-01", null).statusCode()).isEqualTo(400);
        assertThat(request("GET", "/api/summary", null).statusCode()).isEqualTo(400);
    }

    @Test
    void normalizesTextAndReturnsNotFoundForUnknownUpdate() throws Exception {
        HttpResponse<String> created = request("POST", "/api/transactions",
                entry("INCOME", "  Example  ", "  Work  ", "10", "2026-12-01"));
        assertThat(json.readTree(created.body()).get("description").asString()).isEqualTo("Example");
        assertThat(json.readTree(created.body()).get("category").asString()).isEqualTo("Work");
        assertThat(request("PUT", "/api/transactions/999999",
                entry("INCOME", "Missing", "Work", "1", "2026-12-01")).statusCode()).isEqualTo(404);
    }

    @Test
    void loadsDemoOnceWithoutReplacingUserData() throws Exception {
        assertThat(request("POST", "/api/demo", "{\"confirm\":false}").statusCode()).isEqualTo(400);
        assertThat(request("POST", "/api/demo", "{\"confirm\":true}").statusCode()).isEqualTo(200);
        assertThat(request("POST", "/api/demo", "{\"confirm\":true}").statusCode()).isEqualTo(409);
        assertThat(json.readTree(request("GET", "/api/transactions?month=" + YearMonth.now(java.time.Clock.systemUTC()), null).body()).size()).isEqualTo(5);
    }

    @Test
    void concurrentDemoRequestsCannotDuplicateTheLedger() throws Exception {
        List<CompletableFuture<HttpResponse<String>>> calls = IntStream.range(0, 2)
                .mapToObj(i -> http.sendAsync(buildRequest("POST", "/api/demo", "{\"confirm\":true}"),
                        HttpResponse.BodyHandlers.ofString())).toList();
        List<Integer> statuses = calls.stream().map(CompletableFuture::join).map(HttpResponse::statusCode).sorted().toList();
        assertThat(statuses).containsExactly(200, 409);
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM budget_transactions", Long.class)).isEqualTo(5L);
    }

    private String entry(String type, String description, String category, String amount, String date) {
        return """
                {"type":"%s","description":"%s","category":"%s","amount":"%s","date":"%s"}
                """.formatted(type, description, category, amount, date);
    }

    private HttpRequest buildRequest(String method, String path, String body) {
        return HttpRequest.newBuilder(URI.create("http://127.0.0.1:" + port + path))
                .header("Content-Type", "application/json")
                .method(method, body == null ? HttpRequest.BodyPublishers.noBody() : HttpRequest.BodyPublishers.ofString(body))
                .build();
    }

    private HttpResponse<String> request(String method, String path, String body) throws Exception {
        return http.send(buildRequest(method, path, body), HttpResponse.BodyHandlers.ofString());
    }
}
