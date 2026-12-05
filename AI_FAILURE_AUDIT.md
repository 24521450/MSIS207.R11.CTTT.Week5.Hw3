# Implementation audit

- Reading history before a channel subscribes can miss new messages. The client waits for subscription success, fetches recent history and merges it with received messages by ID.
- Adding the message callback to the connection effect would cause updates to reconnect the socket. Effect Events expose current callbacks without making them dependencies.
- A MongoDB standalone instance cannot serve change streams. The backend checks replica-set or sharded topology during startup.
- An asynchronous event handler alone does not retry a failed publish. The stream advances its in-memory checkpoint after publication and retries from that checkpoint on failure.
- The Pusher SDK defers sending its unsubscribe frame. Calling unsubscribe immediately before disconnect produced a closed-socket error in the Chrome test. Cleanup now detaches callbacks, disconnects the socket, and then removes the channel from the client.
