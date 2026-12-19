

import java.io.*;
import java.net.ServerSocket;
import java.net.Socket;

public class Server {

    // 10 FAQ answers (index 0 = question 1). Chatbot / website yahan se answer leta hai
    static String[] ANSWERS = {
        "Sign up as a Resident with your name, room, email and password. Then log in and click New Complaint.",
        "Choose a category (Electrical, Plumbing, Cleaning or Internet), set the priority, describe the problem and submit.",
        "The staff member with the least open work in that category gets your complaint automatically.",
        "Open My Complaints. Every complaint shows its status: Pending, In Progress or Resolved.",
        "Yes. You get a notification (bell icon) every time your complaint status changes.",
        "Yes. Once a complaint is Resolved, you can rate the work from 1 to 5 stars.",
        "Admin posts notices on the Notice Board. Residents and staff get a notification for every new notice.",
        "Staff accounts are created by the admin. Staff see their assigned complaints and update the status.",
        "Use the Forgot password link on the login page and follow the steps to set a new password.",
        "Use the Contact desk on this page, or visit the hostel office on the ground floor."
    };

    // Keywords for each FAQ (chatbot ke typed sawal ko match karne ke liye). Naya keyword add karna ho to yahan likho
    static String[][] KEYWORDS = {
        {"account", "sign up", "signup", "register", "registration", "create", "join"},                                  // 1
        {"submit", "complaint", "report", "raise", "problem", "category", "priority", "file"},                          // 2
        {"assign", "assigned", "staff", "technician", "worker", "who", "handle", "fix"},                                // 3
        {"track", "status", "progress", "pending", "resolved", "follow", "check", "update"},                            // 4
        {"notification", "notifications", "notify", "alert", "alerts", "bell", "inform", "updates"},                    // 5
        {"rate", "rating", "ratings", "star", "stars", "review", "feedback"},                                           // 6
        {"notice", "notices", "announcement", "announcements", "board", "news"},                                        // 7
        {"staff account", "staff login", "create staff", "add staff", "staff member", "staff work", "technician login"}, // 8
        {"forgot", "forget", "password", "reset", "recover", "lost", "change password"},                                // 9
        {"contact", "office", "phone", "call", "email", "reach", "address", "visit", "timing", "timings", "location"}   // 10
    };

    // Typed sawal ke liye best FAQ dhoondta hai. Kam se kam 2 keywords match hon tabhi jawab deta hai
    static String findAnswer(String question) {
        String q = " " + question.toLowerCase().replaceAll("[^a-z0-9 ]", " ").replaceAll("\\s+", " ") + " ";
        int best = -1, bestScore = 0;
        for (int i = 0; i < KEYWORDS.length; i++) {
            int score = 0;
            for (String k : KEYWORDS[i]) {
                if (q.contains(" " + k + " ")) score++;
            }
            if (score > bestScore) { bestScore = score; best = i; }
        }
        return (bestScore >= 2) ? ANSWERS[best] : "NOMATCH";
    }

    public static void main(String[] args) throws IOException {

        ServerSocket serverSocket = new ServerSocket(5000);
        System.out.println("FAQ Server started on port 5000...");

        while (true) {
            try (Socket socket = serverSocket.accept();
                 BufferedReader br = new BufferedReader(new InputStreamReader(socket.getInputStream()));
                 BufferedWriter bw = new BufferedWriter(new OutputStreamWriter(socket.getOutputStream()))) {

                System.out.println("\nClient connected: " + socket.getInetAddress());

                boolean running = true;

                while (running) {
                    String request = br.readLine();
                    if (request == null) {
                        System.out.println("Client disconnected.");
                        break;
                    }

                    System.out.println("Raw request from client: " + request);

                    // Format: "choice:" e.g., "3:"  (choice = FAQ number, 11 = exit)
                    // Chatbot typed sawal: "12:question text"
                    String[] parts = request.split(":", 2);
                    int choice;

                    try {
                        choice = Integer.parseInt(parts[0].trim());
                        System.out.println("Parsed -> FAQ number: " + choice);
                    } catch (NumberFormatException ex) {
                        String bad = "Invalid format received. Expected: number:";
                        System.out.println("Error: " + bad);
                        bw.write(bad);
                        bw.newLine();
                        bw.flush();
                        continue;
                    }

                    String response;

                    if (choice >= 1 && choice <= 10) {
                        response = ANSWERS[choice - 1];
                    } else if (choice == 12) {
                        String text = (parts.length > 1) ? parts[1] : "";
                        System.out.println("Chatbot question: " + text);
                        response = findAnswer(text);
                    } else if (choice == 11) {
                        response = "Goodbye! Connection closing.";
                        running = false;
                    } else {
                        response = "Invalid option. Choose 1-10 (11 to exit).";
                    }

                    System.out.println("Response sent to client: " + response);

                    bw.write(response);
                    bw.newLine();
                    bw.flush();
                }

                System.out.println("Session ended for this client.");

            } catch (Exception e) {
                e.printStackTrace();
            }
        }
    }
}