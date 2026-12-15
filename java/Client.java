

import java.io.*;
import java.net.Socket;
import java.util.Scanner;

// Console client (testing ke liye). Website ka client server.js mein hai, protocol same hai.
public class Client {
    public static void main(String[] args) {

        try (Socket socket = new Socket("localhost", 5000);
             BufferedReader br = new BufferedReader(new InputStreamReader(socket.getInputStream()));
             BufferedWriter bw = new BufferedWriter(new OutputStreamWriter(socket.getOutputStream()));
             Scanner sc = new Scanner(System.in)) {

            int choice;

            do {
                System.out.println("\n=== HostelCare FAQ ===");
                System.out.println("Enter FAQ number (1-10), or 11 to exit");
                System.out.print("Select option: ");

                while (!sc.hasNextInt()) {
                    System.out.print("Please enter a valid number (1-11): ");
                    sc.next();
                }
                choice = sc.nextInt();

                bw.write(choice + ":");
                bw.newLine();
                bw.flush();

                String response = br.readLine();
                System.out.println("Server: " + response);

            } while (choice != 11);

        } catch (IOException e) {
            e.printStackTrace();
        }
    }
}