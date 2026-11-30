package com.cuelock.ocr

import androidx.camera.core.ExperimentalGetImage
import androidx.camera.core.ImageCapture
import androidx.camera.core.ImageCaptureException
import androidx.camera.core.ImageProxy
import androidx.camera.view.LifecycleCameraController
import androidx.camera.view.PreviewView
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.material3.Button
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.core.content.ContextCompat
import androidx.lifecycle.compose.LocalLifecycleOwner
import com.google.mlkit.vision.common.InputImage
import com.google.mlkit.vision.text.TextRecognition
import com.google.mlkit.vision.text.latin.TextRecognizerOptions

@ExperimentalGetImage
@Composable
fun PageScanner(onText: (String) -> Unit, onFailure: () -> Unit) {
    val context = LocalContext.current
    val owner = LocalLifecycleOwner.current
    val camera = remember { LifecycleCameraController(context).apply { setEnabledUseCases(LifecycleCameraController.IMAGE_CAPTURE) } }
    val recognizer = remember { TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS) }
    var capturing by remember { mutableStateOf(false) }
    var available by remember { mutableStateOf(false) }
    DisposableEffect(camera, owner) {
        try { camera.bindToLifecycle(owner); available = true }
        catch (_: Exception) { onFailure() }
        onDispose { camera.unbind(); recognizer.close() }
    }
    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
        AndroidView(factory = { PreviewView(it).apply { controller = camera } },
            modifier = Modifier.fillMaxWidth().height(300.dp))
        Button(enabled = available && !capturing, onClick = {
            capturing = true
            camera.takePicture(ContextCompat.getMainExecutor(context), object : ImageCapture.OnImageCapturedCallback() {
                override fun onCaptureSuccess(image: ImageProxy) {
                    val media = image.image
                    if (media == null) { image.close(); capturing = false; onFailure(); return }
                    recognizer.process(InputImage.fromMediaImage(media, image.imageInfo.rotationDegrees))
                        .addOnSuccessListener { onText(it.text) }
                        .addOnFailureListener { onFailure() }
                        .addOnCompleteListener { image.close(); capturing = false }
                }
                override fun onError(exception: ImageCaptureException) { capturing = false; onFailure() }
            })
        }) { Text(if (capturing) "Reading page…" else "Scan this page") }
    }
}
