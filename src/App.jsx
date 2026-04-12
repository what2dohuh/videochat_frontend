import { useEffect, useRef } from "react";
import io from "socket.io-client";

const socket = io("https://videochat-backend-hrbs.onrender.com");

function App() {
  const localVideo = useRef(null);
  const remoteVideo = useRef(null);
  const peerConnection = useRef(null);
  const partnerId = useRef(null);
  const localStream = useRef(null);
  const pendingCandidates = useRef([]);
  const isOfferer = useRef(false); 

  useEffect(() => {
    async function init() {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: true,
          audio: true,
        });
        localStream.current = stream;
        if (localVideo.current) {
          localVideo.current.srcObject = stream;
        }
      } catch (err) {
        console.error("Media error:", err);
      }
    }

    init();

    socket.on("matched", async ({ id, isInitiator }) => {
  
      partnerId.current = id;
      isOfferer.current = isInitiator;

      await createPeerConnection();

      if (isInitiator) {
        const offer = await peerConnection.current.createOffer();
        await peerConnection.current.setLocalDescription(offer);
        socket.emit("signal", { to: id, data: { sdp: offer } });
      }
      
    });

    socket.on("signal", async ({ from, data }) => {
      partnerId.current = from;

      if (!peerConnection.current) {
        await createPeerConnection();
      }

      const pc = peerConnection.current;

      if (data.sdp) {
        const sdp = new RTCSessionDescription(data.sdp);

        if (
          (sdp.type === "offer" && pc.signalingState !== "stable") ||
          (sdp.type === "answer" &&
            pc.signalingState !== "have-local-offer" &&
            pc.signalingState !== "have-remote-pranswer")
        ) {
          console.warn(
            `Skipping SDP type=${sdp.type} in state=${pc.signalingState}`
          );
          return;
        }

        await pc.setRemoteDescription(sdp);

        for (const candidate of pendingCandidates.current) {
          try {
            await pc.addIceCandidate(candidate);
          } catch (e) {
            console.warn("Buffered ICE error:", e);
          }
        }
        pendingCandidates.current = [];

        if (sdp.type === "offer") {
          const answer = await pc.createAnswer();
          await pc.setLocalDescription(answer);
          socket.emit("signal", {
            to: from,
            data: { sdp: answer },
          });
        }
      }

      if (data.candidate) {
        const candidate = new RTCIceCandidate(data.candidate);
        if (pc.remoteDescription) {
          try {
            await pc.addIceCandidate(candidate);
          } catch (err) {
            console.error("ICE error:", err);
          }
        } else {
          pendingCandidates.current.push(candidate);
        }
      }
    });

    socket.on("partner-disconnected", () => {
      if (remoteVideo.current) remoteVideo.current.srcObject = null;
      if (peerConnection.current) {
        peerConnection.current.close();
        peerConnection.current = null;
      }
      pendingCandidates.current = [];
      partnerId.current = null;
      isOfferer.current = false;
    });

    return () => {
      socket.off("matched");
      socket.off("signal");
      socket.off("partner-disconnected");
    };
  }, []);

  async function createPeerConnection() {
    if (peerConnection.current) {
      peerConnection.current.close();
      peerConnection.current = null;
    }
    pendingCandidates.current = [];

const pc = new RTCPeerConnection({
  iceServers: [
    { urls: "stun:stun.l.google.com:19302" },
    { urls: "stun:stun1.l.google.com:19302" },
    {
      urls: "turn:openrelay.metered.ca:80",
      username: "openrelayproject",
      credential: "openrelayproject",
    },
    {
      urls: "turn:openrelay.metered.ca:443",
      username: "openrelayproject",
      credential: "openrelayproject",
    },
    {
      urls: "turn:openrelay.metered.ca:443?transport=tcp",
      username: "openrelayproject",
      credential: "openrelayproject",
    },
  ],
});
    if (localStream.current) {
      localStream.current.getTracks().forEach((track) => {
        pc.addTrack(track, localStream.current);
      });
    }

    pc.ontrack = (event) => {
      if (remoteVideo.current && event.streams[0]) {
        remoteVideo.current.srcObject = event.streams[0];
      }
    };

    pc.onicecandidate = (event) => {
      if (event.candidate && partnerId.current) {
        socket.emit("signal", {
          to: partnerId.current,
          data: { candidate: event.candidate },
        });
      }
    };

    pc.onconnectionstatechange = () => {
      console.log("Connection state:", pc.connectionState);
    };

    pc.onsignalingstatechange = () => {
      console.log("Signaling state:", pc.signalingState); 
    };

    peerConnection.current = pc;
    return pc;
  }

  const handleNext = () => {
    if (remoteVideo.current) remoteVideo.current.srcObject = null;
    if (peerConnection.current) {
      peerConnection.current.close();
      peerConnection.current = null;
    }
    pendingCandidates.current = [];
    partnerId.current = null;
    isOfferer.current = false;
    socket.emit("next");
  };

  return (
    <div>
       <video ref={localVideo} autoPlay muted playsInline />
      <video ref={remoteVideo} autoPlay playsInline />
      <button onClick={handleNext}>Next</button>
    </div>
  );
}

export default App;
